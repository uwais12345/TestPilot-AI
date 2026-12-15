"""Consent-controlled Groq runtime failure debugging and patch proposal service."""

import ast
import difflib
import json
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session
import math

from app.models.entities import AIFinding, DebugAnalysis, Finding, Project, TestResult, TestRun
from app.schemas.schemas import (
    DebugAnalysisResponse,
    DebugProposalResponse,
    GroqDebugPayload,
)
from app.services.exceptions import GroqRateLimitError, GroqServiceError
from app.services.groq_client import call_groq_structured
from app.services.learning_service import retrieve_relevant_patterns
from app.utils.path_safety import SecurityValidationError, validate_relative_path

_SECRET_REDACTION_PATTERNS = [
    (re.compile(r"(gsk_[A-Za-z0-9_-]{12,})"), "[REDACTED_GROQ_KEY]"),
    (re.compile(r"(ghp_[A-Za-z0-9]{16,}|github_pat_[A-Za-z0-9_]{20,})"), "[REDACTED_GITHUB_TOKEN]"),
    (re.compile(r"\b(AKIA[0-9A-Z]{16})\b"), "[REDACTED_AWS_KEY]"),
    (re.compile(r"(?i)\bBearer\s+[A-Za-z0-9._-]{12,}\b"), "Bearer [REDACTED_TOKEN]"),
    (re.compile(r"(sk_[A-Za-z0-9_-]{8,})"), "[REDACTED_SECRET_KEY]"),
    (
        re.compile(
            r"(?i)(password|secret|api_key|token)\s*=\s*(['\"])[^'\"]{4,}\2"
        ),
        r'\1=\2[REDACTED]\2',
    ),
]

_DEBUG_SYSTEM_PROMPT = """You are a senior Python debugging and software quality engineer.
Analyze the failing Pytest runtime test results, tracebacks, and source code.
For each distinct runtime failure, explain the root cause, state assumptions about intended behavior,
and propose a minimal, targeted replacement snippet that preserves all unrelated code.

STRICT RULES:
- Return ONLY a valid JSON object matching this exact schema:
{
  "summary": "Concise 2-3 sentence debugging summary.",
  "proposals": [
    {
      "test_name": "name of the failed test",
      "target_file": "exact relative source file path from the project",
      "category": "One of: Arithmetic Error | Input Validation | Off-by-One Error | Conditional Logic | Incomplete Implementation | Security Weakness | Runtime Error | Logic Bug",
      "root_cause": "Clear explanation of why the test failed.",
      "linked_finding_summary": "Related Phase 1/2 static or AI finding if any, else null",
      "assumptions": ["Explicit assumption about intended behavior"],
      "correction_strategy": "Brief description of the minimal fix",
      "original_lines": ["exact verbatim line(s) from target_file to replace"],
      "replacement_lines": ["replacement line(s) with matching indentation"]
    }
  ]
}
- `original_lines` MUST contain at least 1 exact verbatim line from `target_file` (never return `[]`; if adding new code, include the enclosing `def` or adjacent line in both `original_lines` and `replacement_lines`).
- Keep changes minimal and strictly scoped to the defective function or block.
- Never weaken or modify test files unless the test itself is broken; prioritize fixing the defective application source code.
"""


def redact_secrets(text: str) -> str:
    """Redact credential-like literals before sending code or tracebacks to external AI."""
    redacted = text
    for pattern, replacement in _SECRET_REDACTION_PATTERNS:
        redacted = pattern.sub(replacement, redacted)
    return redacted


def _find_and_apply_snippet(source: str, original_snippet: str, replacement_snippet: str) -> tuple[Optional[str], Optional[str]]:
    """Locate original_snippet in source (exact or line-ending normalized) and apply replacement."""
    norm_src = source.replace("\r\n", "\n")
    norm_orig = original_snippet.replace("\r\n", "\n")
    norm_repl = replacement_snippet.replace("\r\n", "\n")

    if norm_orig and norm_orig in norm_src:
        patched = norm_src.replace(norm_orig, norm_repl, 1)
        return patched, None

    # Fallback: match stripped lines block while preserving exact block boundaries
    src_lines = norm_src.splitlines()
    orig_lines = [ln.strip() for ln in norm_orig.splitlines() if ln.strip()]
    if orig_lines:
        for idx in range(len(src_lines) - len(orig_lines) + 1):
            window = [src_lines[idx + j].strip() for j in range(len(orig_lines))]
            if window == orig_lines:
                new_lines = src_lines[:idx] + norm_repl.splitlines() + src_lines[idx + len(orig_lines) :]
                return "\n".join(new_lines) + ("\n" if norm_src.endswith("\n") else ""), None

    return None, "Proposed original_lines did not match any contiguous block in target_file."


def _validate_patch_and_diff(
    target_file: str,
    source_text: str,
    original_snippet: str,
    replacement_snippet: str,
) -> tuple[str, bool, Optional[str]]:
    patched, match_err = _find_and_apply_snippet(source_text, original_snippet, replacement_snippet)
    if patched is None:
        diff = "\n".join(
            difflib.unified_diff(
                original_snippet.splitlines(),
                replacement_snippet.splitlines(),
                fromfile=f"a/{target_file}",
                tofile=f"b/{target_file}",
                lineterm="",
            )
        )
        return diff, False, match_err

    diff = "\n".join(
        difflib.unified_diff(
            source_text.replace("\r\n", "\n").splitlines(),
            patched.splitlines(),
            fromfile=f"a/{target_file}",
            tofile=f"b/{target_file}",
            lineterm="",
        )
    )
    try:
        ast.parse(patched)
        return diff, True, None
    except SyntaxError as exc:
        return diff, False, f"Patched code SyntaxError at line {exc.lineno}: {exc.msg}"


_FAILURE_BATCH_SIZE = 2
_MAX_FAILURES_PER_RUN = 6
_MAX_SOURCE_CHARS_PER_FILE = 1400
_MAX_TRACEBACK_CHARS = 700
_MAX_FAILURE_MSG_CHARS = 350


def _clean_container_paths(text: str) -> str:
    return text.replace("/workspace/src/", "").replace("/workspace/ai_tests/", "ai_tests/")


def _compact_traceback(traceback_text: str) -> str:
    cleaned = _clean_container_paths(redact_secrets(traceback_text or "")).strip()
    if len(cleaned) <= _MAX_TRACEBACK_CHARS:
        return cleaned
    return "...[trimmed]\n" + cleaned[-_MAX_TRACEBACK_CHARS:]


def _infer_file_candidates(result: TestResult, source_files: dict[str, str]) -> list[str]:
    """Identify which project source files are referenced by this failing test."""
    haystack = "\n".join(
        [
            result.file_path or "",
            result.test_name or "",
            result.failure_message or "",
            result.traceback or "",
        ]
    ).lower()
    matched: list[str] = []
    for rel in source_files:
        stem = Path(rel).stem.lower()
        rel_low = rel.lower()
        if rel_low in haystack or (len(stem) > 2 and stem in haystack):
            matched.append(rel)
    return matched


def _trim_source_context(content: str, traceback_text: str) -> str:
    """Keep compact source context, centering on traceback line numbers when present."""
    if len(content) <= _MAX_SOURCE_CHARS_PER_FILE:
        return content
    line_matches = [
        int(m.group(1))
        for m in re.finditer(r":(\d+):", traceback_text or "")
        if m.group(1).isdigit()
    ]
    lines = content.splitlines()
    if line_matches:
        anchor = max(0, min(line_matches) - 1)
        start = max(0, anchor - 20)
        end = min(len(lines), anchor + 35)
        snippet = "\n".join(f"{idx + 1}: {lines[idx]}" for idx in range(start, end))
        if len(snippet) <= _MAX_SOURCE_CHARS_PER_FILE:
            return snippet
        return snippet[:_MAX_SOURCE_CHARS_PER_FILE]
    return content[:_MAX_SOURCE_CHARS_PER_FILE]


def _infer_bug_category(
    groq_category: Optional[str],
    ai_issue_type: Optional[str],
    static_category: Optional[str],
    root_cause: str,
    orig_snippet: str,
) -> str:
    """Resolve a specific, non-collapsed defect category for learning isolation."""
    if groq_category and groq_category.strip() and groq_category.strip().lower() != "logic bug":
        return groq_category.strip()[:64]
    text = f"{root_cause} {orig_snippet}".lower()
    if static_category == "Security" or ai_issue_type == "Security Risk":
        return "Security Weakness"
    if ai_issue_type == "Placeholder" or "notimplemented" in text or re.search(r"\bpass\b", orig_snippet):
        return "Incomplete Implementation"
    if "off-by-one" in text or "off by one" in text or "indexerror" in text or "range(len" in text:
        return "Off-by-One Error"
    if ai_issue_type == "Validation Gap" or "validation" in text or "negative" in text or "valueerror" in text:
        return "Input Validation"
    if "condition" in text or "threshold" in text or "<=" in orig_snippet or ">=" in orig_snippet or "<" in orig_snippet:
        return "Conditional Logic"
    if "discount" in text or "percent" in text or "arithmetic" in text or "formula" in text or "zerodivision" in text:
        return "Arithmetic Error"
    if groq_category and groq_category.strip():
        return groq_category.strip()[:64]
    if ai_issue_type:
        return ai_issue_type[:64]
    return "Logic Bug"


def _batch_failures(
    failing_results: list[TestResult],
    source_files: dict[str, str],
) -> list[tuple[list[TestResult], list[str]]]:
    """Group distinct failing tests into small context-focused batches for low TPM usage."""
    seen_signatures: set[tuple[str, str]] = set()
    unique_results: list[TestResult] = []
    for res in failing_results:
        candidates = tuple(_infer_file_candidates(res, source_files))
        sig = (
            candidates[0] if candidates else res.file_path,
            (res.failure_message or res.test_name)[:100].strip(),
        )
        if sig not in seen_signatures:
            seen_signatures.add(sig)
            unique_results.append(res)
    if not unique_results:
        unique_results = failing_results[:_FAILURE_BATCH_SIZE]

    selected = unique_results[:_MAX_FAILURES_PER_RUN]
    # Sort by primary inferred source file so related failures share one compact batch
    selected.sort(
        key=lambda r: (
            (_infer_file_candidates(r, source_files) or [r.file_path])[0],
            r.test_name,
        )
    )

    batches: list[tuple[list[TestResult], list[str]]] = []
    for idx in range(0, len(selected), _FAILURE_BATCH_SIZE):
        chunk = selected[idx : idx + _FAILURE_BATCH_SIZE]
        rel_files: list[str] = []
        for item in chunk:
            for cand in _infer_file_candidates(item, source_files):
                if cand not in rel_files:
                    rel_files.append(cand)
        if not rel_files:
            rel_files = list(source_files.keys())[:2]
        batches.append((chunk, rel_files[:2]))
    return batches


def run_runtime_debugging(
    db: Session,
    project: Project,
    test_run: TestRun,
    source_sharing_consent: bool,
    test_result_id: Optional[str] = None,
) -> DebugAnalysisResponse:
    """Analyze failed/errored tests from test_run in compact batches using Groq after consent."""
    if not source_sharing_consent:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Explicit source-sharing consent is required before sending code and failure traces to Groq.",
        )

    stmt = select(TestResult).where(
        TestResult.test_run_id == test_run.id,
        TestResult.status.in_(["failed", "error"]),
    )
    if test_result_id:
        stmt = stmt.where(TestResult.id == test_result_id)
    failing_results = list(db.scalars(stmt).all())

    if not failing_results:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No failed or errored test results found in this test run to debug.",
        )

    workspace_root = Path(project.workspace_path).resolve()
    # Collect non-test Python source files first so batches select only relevant targets
    source_files: dict[str, str] = {}
    for py_path in sorted(workspace_root.rglob("*.py")):
        if py_path.is_symlink():
            continue
        rel = py_path.relative_to(workspace_root).as_posix()
        if any(seg in rel.split("/") for seg in (".git", ".venv", "__pycache__")):
            continue
        if Path(rel).name.startswith("test_") or rel.startswith("tests/") or "/tests/" in f"/{rel}":
            continue
        try:
            source_files[rel] = py_path.read_text(encoding="utf-8", errors="replace")
        except OSError:
            continue

    static_findings = list(
        db.scalars(select(Finding).where(Finding.project_id == project.id)).all()
    )
    ai_findings = list(
        db.scalars(select(AIFinding).where(AIFinding.project_id == project.id)).all()
    )

    batches = _batch_failures(failing_results, source_files)
    batch_summaries: list[str] = []
    proposals: list[DebugProposalResponse] = []
    seen_proposal_keys: set[tuple[str, str]] = set()
    last_model_used = "openai/gpt-oss-120b"

    for batch_results, relevant_files in batches:
        failures_block = "\n\n".join(
            f"Test: {r.test_name} ({r.file_path}) [{r.status}]\n"
            f"Message: {_clean_container_paths(redact_secrets((r.failure_message or '')[:_MAX_FAILURE_MSG_CHARS]))}\n"
            f"Traceback:\n{_compact_traceback(r.traceback or '')}"
            for r in batch_results
        )

        combined_tb = "\n".join(r.traceback or "" for r in batch_results)
        files_block = "\n\n".join(
            f"### {rel}\n```python\n{redact_secrets(_trim_source_context(source_files[rel], combined_tb))}\n```"
            for rel in relevant_files
            if rel in source_files
        )

        relevant_set = set(relevant_files)
        context_findings = "\n".join(
            (
                [
                    f"- [Static {f.rule_id}] {f.file_path}:{f.line_number} {f.title}"
                    for f in static_findings
                    if f.file_path in relevant_set
                ][:3]
                + [
                    f"- [AI {f.issue_type}] {f.file_path}:{f.line_number} {f.title}"
                    for f in ai_findings
                    if f.file_path in relevant_set
                ][:3]
            )[:4]
        )

        batch_query = f"{failures_block}\n{files_block}"
        learned_hits = retrieve_relevant_patterns(
            db,
            batch_query,
            query_chunks=[source_files[rel][:3000] for rel in relevant_files if rel in source_files],
        )
        learned_block = (
            "\n".join(
                f"- [{p.category}] (sim={p.similarity_score}): {p.pattern} -> Strategy: {p.correction_strategy}"
                for p in learned_hits
            )
            if learned_hits
            else "None"
        )

        user_prompt = (
            f"Project: {project.name}\n"
            f"Test Run ID: {test_run.id}\n\n"
            f"Failed / Errored Tests:\n{failures_block}\n\n"
            f"Prior Static & AI Findings:\n{context_findings or 'None'}\n\n"
            f"Advisory Verified Patterns From Learning Memory:\n{learned_block}\n\n"
            f"Relevant Source Files:\n{files_block}"
        )

        try:
            call_res = call_groq_structured(
                system_prompt=_DEBUG_SYSTEM_PROMPT,
                user_prompt=user_prompt,
                response_model=GroqDebugPayload,
                temperature=0.1,
                max_tokens=1100,
            )
        except GroqRateLimitError as exc:
            retry_secs = max(1, math.ceil(exc.retry_after_seconds or 5.0))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"{exc} Previous analysis and test results remain preserved.",
                headers={"Retry-After": str(retry_secs)},
            ) from exc
        except GroqServiceError as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Groq runtime failure debugging failed: {exc}",
            ) from exc

        last_model_used = call_res.model_used
        if call_res.data.summary:
            batch_summaries.append(call_res.data.summary.strip())

        for item in call_res.data.proposals:
            rel_target = item.target_file.replace("\\", "/").strip()
            for prefix in ("/workspace/src/", "workspace/src/", "./"):
                if rel_target.startswith(prefix):
                    rel_target = rel_target[len(prefix) :]
            if rel_target.startswith("src/") and not (workspace_root / "src").exists():
                rel_target = rel_target[len("src/") :]
            rel_target = rel_target.lstrip("/")
            try:
                resolved = validate_relative_path(workspace_root, rel_target)
            except SecurityValidationError:
                continue
            if not resolved.exists() or not resolved.is_file():
                continue

            actual_source = resolved.read_text(encoding="utf-8", errors="replace")
            orig_snippet = "\n".join(item.original_lines)
            repl_snippet = "\n".join(item.replacement_lines)
            if not orig_snippet.strip():
                diff, syntax_ok, val_err = (
                    "",
                    False,
                    "No original_lines provided for snippet replacement.",
                )
            else:
                prop_key = (rel_target, orig_snippet.strip())
                if prop_key in seen_proposal_keys:
                    continue
                seen_proposal_keys.add(prop_key)
                diff, syntax_ok, val_err = _validate_patch_and_diff(
                    target_file=rel_target,
                    source_text=actual_source,
                    original_snippet=orig_snippet,
                    replacement_snippet=repl_snippet,
                )

            line_num: Optional[int] = None
            if orig_snippet.strip():
                idx_pos = actual_source.find(orig_snippet)
                if idx_pos >= 0:
                    line_num = actual_source[:idx_pos].count("\n") + 1

            matching_ai = [
                af
                for af in ai_findings
                if af.file_path == rel_target
            ]
            matching_static = [
                sf
                for sf in static_findings
                if sf.file_path == rel_target
            ]
            best_ai = (
                min(
                    matching_ai,
                    key=lambda af: abs(af.line_number - (line_num or af.line_number)),
                )
                if matching_ai
                else None
            )
            best_static = (
                min(
                    matching_static,
                    key=lambda sf: abs(sf.line_number - (line_num or sf.line_number)),
                )
                if matching_static
                else None
            )

            resolved_title = (
                (best_ai.title if best_ai else None)
                or item.linked_finding_summary
                or (best_static.title if best_static else None)
                or item.test_name.replace("test_", "").replace("_", " ").strip().capitalize()
            )
            resolved_severity = (
                (best_ai.severity if best_ai else None)
                or (best_static.severity if best_static else None)
                or "Medium"
            )
            if line_num is None:
                line_num = (best_ai.line_number if best_ai else None) or (
                    best_static.line_number if best_static else None
                )

            resolved_category = _infer_bug_category(
                groq_category=item.category,
                ai_issue_type=best_ai.issue_type if best_ai else None,
                static_category=best_static.category if best_static else None,
                root_cause=item.root_cause,
                orig_snippet=orig_snippet,
            )

            proposals.append(
                DebugProposalResponse(
                    test_name=item.test_name,
                    target_file=rel_target,
                    category=resolved_category,
                    defect_title=resolved_title,
                    severity=resolved_severity,  # type: ignore[arg-type]
                    line_number=line_num,
                    root_cause=item.root_cause,
                    linked_finding_summary=item.linked_finding_summary,
                    assumptions=item.assumptions,
                    correction_strategy=item.correction_strategy,
                    original_snippet=orig_snippet,
                    replacement_snippet=repl_snippet,
                    unified_diff=diff,
                    patch_syntax_valid=syntax_ok,
                    patch_validation_error=val_err,
                )
            )

    combined_summary = " ".join(dict.fromkeys(batch_summaries)) or "Completed debugging analysis."
    debug_id = str(uuid.uuid4())
    created_at = datetime.now(timezone.utc)
    row = DebugAnalysis(
        id=debug_id,
        test_run_id=test_run.id,
        project_id=project.id,
        model_used=last_model_used,
        summary_text=combined_summary,
        analyses_json=json.dumps([p.model_dump() for p in proposals]),
        created_at=created_at,
    )
    db.add(row)
    db.commit()

    return DebugAnalysisResponse(
        id=debug_id,
        test_run_id=test_run.id,
        project_id=project.id,
        model_used=last_model_used,
        summary_text=combined_summary,
        proposals=proposals,
        created_at=created_at,
    )


def get_latest_debug_analysis(db: Session, test_run_id: str) -> Optional[DebugAnalysisResponse]:
    """Retrieve latest persisted debugging analysis for a test run."""
    row = db.scalars(
        select(DebugAnalysis)
        .where(DebugAnalysis.test_run_id == test_run_id)
        .order_by(DebugAnalysis.created_at.desc())
        .limit(1)
    ).first()
    if not row:
        return None
    proposals: list[DebugProposalResponse] = []
    try:
        raw = json.loads(row.analyses_json)
        if isinstance(raw, list):
            proposals = [DebugProposalResponse.model_validate(item) for item in raw]
    except (ValueError, Exception):
        proposals = []

    return DebugAnalysisResponse(
        id=row.id,
        test_run_id=row.test_run_id,
        project_id=row.project_id,
        model_used=row.model_used,
        summary_text=row.summary_text,
        proposals=proposals,
        created_at=row.created_at,
    )
