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

from app.models.entities import AIFinding, DebugAnalysis, Finding, Project, TestResult, TestRun
from app.schemas.schemas import (
    DebugAnalysisResponse,
    DebugProposalResponse,
    GroqDebugPayload,
)
from app.services.exceptions import GroqServiceError
from app.services.groq_client import call_groq_structured
from app.utils.path_safety import SecurityValidationError, validate_relative_path

_SECRET_REDACTION_PATTERNS = [
    (re.compile(r"(gsk_[A-Za-z0-9_-]{12,})"), "[REDACTED_GROQ_KEY]"),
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
      "root_cause": "Clear explanation of why the test failed.",
      "linked_finding_summary": "Related Phase 1/2 static or AI finding if any, else null",
      "assumptions": ["Explicit assumption about intended behavior"],
      "correction_strategy": "Brief description of the minimal fix",
      "original_lines": ["exact verbatim line(s) from target_file to replace"],
      "replacement_lines": ["replacement line(s) with matching indentation"]
    }
  ]
}
- `original_lines` MUST match verbatim consecutive lines in `target_file`.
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


def run_runtime_debugging(
    db: Session,
    project: Project,
    test_run: TestRun,
    source_sharing_consent: bool,
    test_result_id: Optional[str] = None,
) -> DebugAnalysisResponse:
    """Analyze failed/errored tests from test_run using Groq after explicit consent."""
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
    # Collect non-test Python source files first (bounded) so Groq focuses on target code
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

    def _clean_container_paths(text: str) -> str:
        return text.replace("/workspace/src/", "").replace("/workspace/ai_tests/", "ai_tests/")

    failures_block = "\n\n".join(
        f"Test: {r.test_name} ({r.file_path}) [{r.status}]\n"
        f"Message: {_clean_container_paths(redact_secrets(r.failure_message or ''))}\n"
        f"Traceback:\n{_clean_container_paths(redact_secrets((r.traceback or '')[:2000]))}"
        for r in failing_results[:8]
    )

    files_block = "\n\n".join(
        f"### {rel}\n```python\n{redact_secrets(content[:2200])}\n```"
        for rel, content in list(source_files.items())[:4]
    )

    context_findings = "\n".join(
        [f"- [Static {f.rule_id}] {f.file_path}:{f.line_number} {f.title}" for f in static_findings[:8]]
        + [f"- [AI {f.issue_type}] {f.file_path}:{f.line_number} {f.title}" for f in ai_findings[:8]]
    )

    user_prompt = (
        f"Project: {project.name}\n"
        f"Test Run ID: {test_run.id}\n\n"
        f"Failed / Errored Tests:\n{failures_block}\n\n"
        f"Prior Static & AI Findings:\n{context_findings or 'None'}\n\n"
        f"Workspace Source Files:\n{files_block}"
    )

    try:
        call_res = call_groq_structured(
            system_prompt=_DEBUG_SYSTEM_PROMPT,
            user_prompt=user_prompt,
            response_model=GroqDebugPayload,
            temperature=0.1,
            max_tokens=2000,
        )
    except GroqServiceError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Groq runtime failure debugging failed: {exc}",
        ) from exc

    proposals: list[DebugProposalResponse] = []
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
        diff, syntax_ok, val_err = _validate_patch_and_diff(
            target_file=rel_target,
            source_text=actual_source,
            original_snippet=orig_snippet,
            replacement_snippet=repl_snippet,
        )

        proposals.append(
            DebugProposalResponse(
                test_name=item.test_name,
                target_file=rel_target,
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

    debug_id = str(uuid.uuid4())
    created_at = datetime.now(timezone.utc)
    row = DebugAnalysis(
        id=debug_id,
        test_run_id=test_run.id,
        project_id=project.id,
        model_used=call_res.model_used,
        summary_text=call_res.data.summary,
        analyses_json=json.dumps([p.model_dump() for p in proposals]),
        created_at=created_at,
    )
    db.add(row)
    db.commit()

    return DebugAnalysisResponse(
        id=debug_id,
        test_run_id=test_run.id,
        project_id=project.id,
        model_used=call_res.model_used,
        summary_text=call_res.data.summary,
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
