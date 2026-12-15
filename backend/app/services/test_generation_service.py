"""Phase 2 automated Pytest generation service using Groq AI and AST syntax validation.

Generated test suites are stored in SQLite and never written into or executed
against imported project workspaces during Phase 2.
"""

import ast
import json
import math
import os
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.entities import AIAnalysis, AIFinding, Finding, GeneratedTest, Project
from app.schemas.schemas import (
    GeneratedTestCaseItem,
    GeneratedTestResponse,
    GeneratedTestsListResponse,
    GroqGeneratedTestPayload,
)
from app.services.exceptions import GroqRateLimitError, GroqServiceError
from app.services.groq_client import call_groq_structured
from app.services.parser_service import parse_project_workspace
from app.utils.path_safety import SecurityValidationError, is_ignored_dir, validate_relative_path

_TEST_GEN_SYSTEM_PROMPT = """You are a senior Python software test automation engineer.
Generate a clean, concise, runnable Pytest unit test module for the given Python source file.
Target normal behavior, boundary/edge cases (empty inputs, zero, negatives, invalid types),
and defects identified in the provided static/AI findings.

STRICT RULES:
- Return ONLY a valid JSON object matching this exact schema:
{
  "test_file_name": "test_<module>_ai.py",
  "test_cases": [
    {
      "name": "test_function_scenario",
      "target_function": "function_or_method_name",
      "scenario": "What condition or edge case is tested",
      "expected_behavior": "Expected assertion or raised exception"
    }
  ],
  "test_lines": [
    "import pytest",
    "from module import func",
    "",
    "def test_example():",
    "    assert True"
  ]
}
- `test_lines` MUST be an array of Python source lines forming syntactically valid Python 3.12 Pytest code.
- Import directly from the target module path provided in the prompt.
- Keep tests focused (4-8 unit tests) without markdown fences inside `test_lines`.
- Do not execute destructive OS commands, network calls, or infinite loops in generated tests.
"""

_MAX_AUTO_TARGETS = 5


def _sanitize_test_filename(raw_name: str, target_rel_path: str) -> str:
    base = Path(raw_name).name
    stem = re.sub(r"[^A-Za-z0-9_]", "_", Path(base).stem or Path(target_rel_path).stem)
    if not stem.startswith("test_"):
        stem = f"test_{stem}"
    if not stem.endswith("_ai"):
        stem = f"{stem}_ai"
    return f"{stem}.py"


def _validate_python_syntax(code: str) -> tuple[bool, Optional[str]]:
    try:
        ast.parse(code)
        return True, None
    except SyntaxError as exc:
        return False, f"SyntaxError at line {exc.lineno}: {exc.msg}"


def _module_import_hint(rel_path: str) -> str:
    without_ext = rel_path[:-3] if rel_path.endswith(".py") else rel_path
    parts = [p for p in without_ext.split("/") if p]
    if parts and parts[0] == "src" and len(parts) > 1:
        parts = parts[1:]
    if parts and parts[-1] == "__init__":
        parts = parts[:-1]
    return ".".join(parts) if parts else Path(rel_path).stem


def _select_target_files(workspace_root: Path, requested_file: Optional[str]) -> list[Path]:
    root_resolved = workspace_root.resolve()
    if requested_file:
        try:
            resolved = validate_relative_path(root_resolved, requested_file)
        except SecurityValidationError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
        if not resolved.exists() or not resolved.is_file() or resolved.suffix != ".py":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="target_file must point to an existing Python (.py) file in the workspace.",
            )
        return [resolved]

    parse_output = parse_project_workspace(root_resolved)
    files_with_symbols = {
        s.file_path for s in parse_output.symbols if s.kind in {"function", "async_function", "class"}
    }

    candidates: list[Path] = []
    for dirpath, dirnames, filenames in os.walk(root_resolved, followlinks=False):
        dirnames[:] = sorted(d for d in dirnames if not is_ignored_dir(d))
        for fname in sorted(filenames):
            if not fname.endswith(".py"):
                continue
            fpath = Path(dirpath) / fname
            if fpath.is_symlink():
                continue
            rel = fpath.resolve().relative_to(root_resolved).as_posix()
            is_test = fname.startswith("test_") or "/tests/" in f"/{rel}" or rel.startswith("tests/")
            if is_test:
                continue
            if rel in files_with_symbols:
                candidates.append(fpath)

    if not candidates:
        # Fall back to any non-test python file
        for rel in parse_output.python_files:
            if not Path(rel).name.startswith("test_"):
                candidates.append(root_resolved / rel)

    return candidates[:_MAX_AUTO_TARGETS]


def _row_to_schema(row: GeneratedTest) -> GeneratedTestResponse:
    cases: list[GeneratedTestCaseItem] = []
    try:
        raw_cases = json.loads(row.test_cases_json)
        if isinstance(raw_cases, list):
            cases = [GeneratedTestCaseItem.model_validate(c) for c in raw_cases]
    except (ValueError, Exception):
        cases = []

    return GeneratedTestResponse(
        id=row.id,
        project_id=row.project_id,
        target_file=row.target_file,
        test_file_name=row.test_file_name,
        framework=row.framework,
        model_used=row.model_used,
        test_code=row.test_code,
        test_cases=cases,
        syntax_valid=row.syntax_valid,
        syntax_error=row.syntax_error,
        created_at=row.created_at,
    )


def generate_tests_for_project(
    db: Session,
    project: Project,
    target_file: Optional[str] = None,
) -> GeneratedTestsListResponse:
    """Generate and AST-validate Pytest suites for selected or core source files."""
    workspace_root = Path(project.workspace_path)
    if not workspace_root.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project workspace directory does not exist.",
        )

    targets = _select_target_files(workspace_root, target_file)
    if not targets:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No eligible Python source files found for test generation.",
        )

    latest_ai = db.scalars(
        select(AIAnalysis)
        .where(AIAnalysis.project_id == project.id, AIAnalysis.status == "completed")
        .order_by(AIAnalysis.created_at.desc())
        .limit(1)
    ).first()

    static_findings = list(
        db.scalars(select(Finding).where(Finding.project_id == project.id)).all()
    )
    ai_findings = (
        list(db.scalars(select(AIFinding).where(AIFinding.ai_analysis_id == latest_ai.id)).all())
        if latest_ai
        else []
    )
    parse_output = parse_project_workspace(workspace_root)
    root_resolved = workspace_root.resolve()

    created_tests: list[GeneratedTestResponse] = []

    for fpath in targets:
        rel_path = fpath.resolve().relative_to(root_resolved).as_posix()
        source = fpath.read_text(encoding="utf-8", errors="replace")
        module_hint = _module_import_hint(rel_path)

        file_symbols = [s for s in parse_output.symbols if s.file_path == rel_path]
        file_static = [f for f in static_findings if f.file_path == rel_path]
        file_ai = [f for f in ai_findings if f.file_path == rel_path]

        user_prompt = (
            f"Target File: {rel_path}\n"
            f"Recommended Python Import Module: {module_hint}\n\n"
            f"AST Symbols:\n"
            + (
                "\n".join(f"- {s.kind} {s.name}({', '.join(s.args)})" for s in file_symbols)
                if file_symbols
                else "None"
            )
            + "\n\nStatic Findings for This File:\n"
            + (
                "\n".join(f"- Line {f.line_number}: [{f.rule_id}] {f.title}" for f in file_static[:15])
                if file_static
                else "None"
            )
            + "\n\nAI Findings for This File:\n"
            + (
                "\n".join(
                    f"- Line {f.line_number}: [{f.issue_type}] {f.title} -> {f.root_cause}"
                    for f in file_ai[:10]
                )
                if file_ai
                else "None"
            )
            + f"\n\nSource Code ({rel_path}):\n```python\n{source[:10000]}\n```"
        )

        try:
            call_res = call_groq_structured(
                system_prompt=_TEST_GEN_SYSTEM_PROMPT,
                user_prompt=user_prompt,
                response_model=GroqGeneratedTestPayload,
                temperature=0.1,
                max_tokens=3000,
            )
        except GroqRateLimitError as exc:
            retry_secs = max(1, math.ceil(exc.retry_after_seconds or 5.0))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=(
                    f"{exc} Wait ~{retry_secs}s and retry. "
                    "Previous analysis and generated tests remain preserved."
                ),
                headers={"Retry-After": str(retry_secs)},
            ) from exc
        except GroqServiceError as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Groq Pytest generation failed for {rel_path}: {exc}",
            ) from exc

        test_code = call_res.data.test_code
        syntax_valid, syntax_err = _validate_python_syntax(test_code)

        # If AST syntax check fails, ask Groq once to repair the syntax error
        if not syntax_valid:
            repair_prompt = (
                f"{user_prompt}\n\n"
                f"Previous generated `test_lines` failed Python AST parsing with: {syntax_err}.\n"
                f"Invalid code:\n{test_code}\n\n"
                "Return valid JSON with syntactically valid Python 3.12 `test_lines`."
            )
            try:
                repaired = call_groq_structured(
                    system_prompt=_TEST_GEN_SYSTEM_PROMPT,
                    user_prompt=repair_prompt,
                    response_model=GroqGeneratedTestPayload,
                    temperature=0.0,
                    max_tokens=3000,
                )
                test_code = repaired.data.test_code
                call_res = repaired
                syntax_valid, syntax_err = _validate_python_syntax(test_code)
            except GroqServiceError:
                pass

        safe_name = _sanitize_test_filename(call_res.data.test_file_name, rel_path)
        cases_json = json.dumps([c.model_dump() for c in call_res.data.test_cases])

        row = GeneratedTest(
            id=str(uuid.uuid4()),
            ai_analysis_id=latest_ai.id if latest_ai else None,
            project_id=project.id,
            target_file=rel_path,
            test_file_name=safe_name,
            framework="pytest",
            model_used=call_res.model_used,
            test_code=test_code,
            test_cases_json=cases_json,
            syntax_valid=syntax_valid,
            syntax_error=syntax_err,
            created_at=datetime.now(timezone.utc),
        )
        db.add(row)
        db.commit()
        db.refresh(row)
        created_tests.append(_row_to_schema(row))

    return GeneratedTestsListResponse(
        project_id=project.id,
        total_tests=len(created_tests),
        tests=created_tests,
    )


def list_generated_tests(db: Session, project_id: str) -> GeneratedTestsListResponse:
    """Return all persisted generated Pytest suites for a project ordered newest first."""
    rows = list(
        db.scalars(
            select(GeneratedTest)
            .where(GeneratedTest.project_id == project_id)
            .order_by(GeneratedTest.created_at.desc())
        ).all()
    )
    items = [_row_to_schema(r) for r in rows]
    return GeneratedTestsListResponse(
        project_id=project_id,
        total_tests=len(items),
        tests=items,
    )
