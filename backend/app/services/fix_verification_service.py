"""Temporary sandbox fix verification engine for Phase 3.

Applies approved patches ONLY inside ephemeral sandbox copies, re-runs the exact
same test suite inside Docker, compares baseline vs corrected results, verifies
that original project source hashes remain unchanged, and optionally persists
verified patterns into learning memory.
"""

import ast
import difflib
import hashlib
import json
import os
import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.entities import FixVerification, Project, TestResult, TestRun
from app.schemas.schemas import FixVerificationRequest, FixVerificationResponse, VerificationStatus
from app.services.debugging_service import _find_and_apply_snippet
from app.services.learning_service import store_verified_pattern
from app.services.test_execution_service import execute_tests_in_sandbox
from app.utils.path_safety import SecurityValidationError, is_ignored_dir, validate_relative_path


def _hash_workspace_files(workspace_root: Path) -> dict[str, str]:
    """Compute SHA-256 digests of all project source files (excluding ignored dirs)."""
    hashes: dict[str, str] = {}
    root_resolved = workspace_root.resolve()
    for dirpath, dirnames, filenames in os.walk(root_resolved, followlinks=False):
        dirnames[:] = sorted(d for d in dirnames if not is_ignored_dir(d))
        for fname in sorted(filenames):
            fpath = Path(dirpath) / fname
            if fpath.is_symlink():
                continue
            rel = fpath.resolve().relative_to(root_resolved).as_posix()
            try:
                hashes[rel] = hashlib.sha256(fpath.read_bytes()).hexdigest()
            except OSError:
                pass
    return hashes


def verify_fix_in_sandbox(
    db: Session,
    project: Project,
    payload: FixVerificationRequest,
) -> FixVerificationResponse:
    """Apply an approved patch in a fresh Docker sandbox copy and compare against baseline."""
    if not payload.approval_granted:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Separate explicit approval is required before applying a proposed patch to a temporary sandbox copy.",
        )

    baseline_run = db.get(TestRun, payload.baseline_run_id)
    if not baseline_run or baseline_run.project_id != project.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Baseline test run not found for this project.",
        )

    workspace_root = Path(project.workspace_path).resolve()
    if not workspace_root.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project workspace not found.")

    try:
        target_resolved = validate_relative_path(workspace_root, payload.target_file)
    except SecurityValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    if not target_resolved.exists() or not target_resolved.is_file() or target_resolved.suffix != ".py":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Target file must be an existing Python (.py) file inside the project workspace.",
        )

    rel_target = target_resolved.relative_to(workspace_root).as_posix()
    # Prevent modifying test files to artificially pass tests
    if Path(rel_target).name.startswith("test_") or rel_target.startswith("tests/"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Proposed patches cannot modify test files to obtain passing assertions.",
        )

    hashes_before = _hash_workspace_files(workspace_root)
    original_source = target_resolved.read_text(encoding="utf-8", errors="replace")

    patched_source, match_err = _find_and_apply_snippet(
        original_source, payload.original_snippet, payload.replacement_snippet
    )
    if patched_source is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=match_err or "Original code snippet was not found in target_file.",
        )

    proposed_diff = "\n".join(
        difflib.unified_diff(
            original_source.replace("\r\n", "\n").splitlines(),
            patched_source.splitlines(),
            fromfile=f"a/{rel_target}",
            tofile=f"b/{rel_target}",
            lineterm="",
        )
    )

    verification_id = str(uuid.uuid4())
    created_at = datetime.now(timezone.utc)

    # Syntax check before sandbox run; invalid syntax is recorded as Verification Failed
    try:
        ast.parse(patched_source)
    except SyntaxError as exc:
        hashes_after = _hash_workspace_files(workspace_root)
        integrity_ok = hashes_before == hashes_after
        row = FixVerification(
            id=verification_id,
            project_id=project.id,
            finding_id=payload.finding_id,
            target_file=rel_target,
            baseline_run_id=baseline_run.id,
            corrected_run_id=None,
            proposed_diff=proposed_diff,
            verification_status="Verification Failed",
            source_integrity_verified=integrity_ok,
            comparison_json=json.dumps({"error": f"SyntaxError at line {exc.lineno}: {exc.msg}"}),
            created_at=created_at,
        )
        db.add(row)
        db.commit()
        return FixVerificationResponse(
            id=verification_id,
            project_id=project.id,
            finding_id=payload.finding_id,
            target_file=rel_target,
            baseline_run_id=baseline_run.id,
            corrected_run_id=None,
            proposed_diff=proposed_diff,
            verification_status="Verification Failed",
            source_integrity_verified=integrity_ok,
            baseline_passed=baseline_run.passed,
            baseline_failed=baseline_run.failed + baseline_run.errors,
            baseline_coverage=baseline_run.coverage_percentage,
            notes=[f"Proposed patch failed Python syntax validation: {exc.msg}"],
            created_at=created_at,
        )

    baseline_results = list(
        db.scalars(select(TestResult).where(TestResult.test_run_id == baseline_run.id)).all()
    )
    baseline_selected_ids = json.loads(baseline_run.selected_test_ids_json or "[]")

    # Run identical suite in a fresh Docker sandbox copy with ONLY rel_target patched
    try:
        corrected_run = execute_tests_in_sandbox(
            db=db,
            project=project,
            selected_test_ids=baseline_selected_ids,
            include_existing_tests=baseline_run.include_existing_tests,
            permission_granted=True,
            source_overrides={rel_target: patched_source},
        )
    except HTTPException as exc:
        hashes_after = _hash_workspace_files(workspace_root)
        integrity_ok = hashes_before == hashes_after
        row = FixVerification(
            id=verification_id,
            project_id=project.id,
            finding_id=payload.finding_id,
            target_file=rel_target,
            baseline_run_id=baseline_run.id,
            corrected_run_id=None,
            proposed_diff=proposed_diff,
            verification_status="Blocked",
            source_integrity_verified=integrity_ok,
            comparison_json=json.dumps({"error": str(exc.detail)}),
            created_at=created_at,
        )
        db.add(row)
        db.commit()
        raise

    hashes_after = _hash_workspace_files(workspace_root)
    integrity_ok = hashes_before == hashes_after

    base_map = {(r.file_path, r.test_name): r.status for r in baseline_results}
    corr_map = {(r.file_path, r.test_name): r.status for r in corrected_run.results}

    newly_passing: list[str] = []
    unchanged_passing: list[str] = []
    still_failing: list[str] = []
    regressed: list[str] = []
    for key, base_status in base_map.items():
        corr_status = corr_map.get(key)
        label = f"{key[0]}::{key[1]}"
        if base_status in {"failed", "error"} and corr_status == "passed":
            newly_passing.append(label)
        elif base_status == "passed" and corr_status == "passed":
            unchanged_passing.append(label)
        elif base_status in {"failed", "error"} and corr_status in {"failed", "error"}:
            still_failing.append(label)
        elif base_status == "passed" and corr_status in {"failed", "error"}:
            regressed.append(label)

    # Also detect any newly failing test in corrected run
    for key, corr_status in corr_map.items():
        if key not in base_map and corr_status in {"failed", "error"}:
            regressed.append(f"{key[0]}::{key[1]}")

    if corrected_run.status in {"error", "timed_out"}:
        ver_status: VerificationStatus = "Blocked"
        decision_reason = f"Sandbox execution status was '{corrected_run.status}' so patch outcome could not be verified."
    elif regressed:
        ver_status = "Regression Detected"
        decision_reason = (
            f"Patch rejected from learning memory: introduced {len(regressed)} regression(s) "
            f"({', '.join(regressed[:3])})."
        )
    elif newly_passing and corrected_run.failed == 0 and corrected_run.errors == 0:
        ver_status = "Verified for Tested Behaviour"
        decision_reason = (
            f"All {corrected_run.total_tests} executed tests now pass ({len(newly_passing)} newly passing, "
            f"{len(unchanged_passing)} unchanged passing, 0 regressions)."
        )
    elif newly_passing:
        ver_status = "Partially Verified"
        decision_reason = (
            f"{len(newly_passing)} failing test(s) now pass with 0 regressions across "
            f"{len(unchanged_passing)} passing test(s); {len(still_failing)} test(s) remain failing elsewhere."
        )
    else:
        ver_status = "Verification Failed"
        decision_reason = (
            "Patch did not resolve any previously failing test case in the identical Docker test suite."
        )

    cov_delta = None
    if baseline_run.coverage_percentage is not None and corrected_run.coverage_percentage is not None:
        cov_delta = round(corrected_run.coverage_percentage - baseline_run.coverage_percentage, 2)

    notes = [
        decision_reason,
        "Original imported source workspace hashes verified unchanged after sandbox execution."
        if integrity_ok
        else "WARNING: Original workspace hash mismatch detected!",
        "Passing tests verify only the executed test cases and do not prove the entire application is bug-free.",
    ]

    comparison_payload = {
        "baseline_passed": baseline_run.passed,
        "baseline_failed": baseline_run.failed + baseline_run.errors,
        "corrected_passed": corrected_run.passed,
        "corrected_failed": corrected_run.failed + corrected_run.errors,
        "newly_passing_tests": newly_passing,
        "unchanged_passing_tests": unchanged_passing,
        "still_failing_tests": still_failing,
        "regressed_tests": regressed,
        "decision_reason": decision_reason,
        "coverage_delta": cov_delta,
    }

    row = FixVerification(
        id=verification_id,
        project_id=project.id,
        finding_id=payload.finding_id,
        target_file=rel_target,
        baseline_run_id=baseline_run.id,
        corrected_run_id=corrected_run.id,
        proposed_diff=proposed_diff,
        verification_status=ver_status,
        source_integrity_verified=integrity_ok,
        comparison_json=json.dumps(comparison_payload),
        created_at=created_at,
    )
    db.add(row)
    db.flush()

    learning_pattern_id = None
    if (
        payload.save_to_learning_memory
        and payload.approval_granted
        and ver_status in {"Verified for Tested Behaviour", "Partially Verified"}
        and len(newly_passing) > 0
        and len(regressed) == 0
    ):
        pattern_text = (
            f"{payload.bug_category} in {rel_target}: {payload.original_snippet.strip()}"
        )
        root_cause_text = payload.root_cause or f"Runtime test failure resolved in {rel_target}"
        strategy_text = payload.correction_strategy or f"Replaced defective code with: {payload.replacement_snippet.strip()}"
        stored = store_verified_pattern(
            db=db,
            category=payload.bug_category,
            pattern=pattern_text,
            root_cause=root_cause_text,
            correction_strategy=strategy_text,
            code_snippet=payload.original_snippet,
            verification_id=verification_id,
            baseline_failed_tests=baseline_run.failed + baseline_run.errors,
            corrected_failed_tests=corrected_run.failed + corrected_run.errors,
            verification_status=ver_status,
            initial_feedback="accepted",
        )
        learning_pattern_id = stored.id

    db.commit()

    return FixVerificationResponse(
        id=verification_id,
        project_id=project.id,
        finding_id=payload.finding_id,
        target_file=rel_target,
        baseline_run_id=baseline_run.id,
        corrected_run_id=corrected_run.id,
        proposed_diff=proposed_diff,
        verification_status=ver_status,
        source_integrity_verified=integrity_ok,
        baseline_passed=baseline_run.passed,
        baseline_failed=baseline_run.failed + baseline_run.errors,
        baseline_coverage=baseline_run.coverage_percentage,
        corrected_passed=corrected_run.passed,
        corrected_failed=corrected_run.failed + corrected_run.errors,
        corrected_coverage=corrected_run.coverage_percentage,
        coverage_delta=cov_delta,
        newly_passing_tests=newly_passing,
        unchanged_passing_tests=unchanged_passing,
        still_failing_tests=still_failing,
        regressed_tests=regressed,
        decision_reason=decision_reason,
        learning_pattern_id=learning_pattern_id,
        notes=notes,
        created_at=created_at,
    )


def list_project_fix_verifications(db: Session, project_id: str) -> list[FixVerificationResponse]:
    """Return persisted sandbox fix verification runs for a project newest first."""
    from app.models.entities import LearningPattern

    rows = list(
        db.scalars(
            select(FixVerification)
            .where(FixVerification.project_id == project_id)
            .order_by(FixVerification.created_at.desc())
        ).all()
    )
    out: list[FixVerificationResponse] = []
    for r in rows:
        comp: dict = {}
        try:
            comp = json.loads(r.comparison_json or "{}")
        except ValueError:
            comp = {}
        base_run = db.get(TestRun, r.baseline_run_id)
        corr_run = db.get(TestRun, r.corrected_run_id) if r.corrected_run_id else None
        lp = db.scalars(
            select(LearningPattern).where(LearningPattern.verification_id == r.id).limit(1)
        ).first()
        reason = comp.get("decision_reason")
        out.append(
            FixVerificationResponse(
                id=r.id,
                project_id=r.project_id,
                finding_id=r.finding_id,
                target_file=r.target_file,
                baseline_run_id=r.baseline_run_id,
                corrected_run_id=r.corrected_run_id,
                proposed_diff=r.proposed_diff,
                verification_status=r.verification_status,  # type: ignore[arg-type]
                source_integrity_verified=r.source_integrity_verified,
                baseline_passed=int(comp.get("baseline_passed", base_run.passed if base_run else 0)),
                baseline_failed=int(
                    comp.get("baseline_failed", (base_run.failed + base_run.errors) if base_run else 0)
                ),
                baseline_coverage=base_run.coverage_percentage if base_run else None,
                corrected_passed=int(comp.get("corrected_passed", corr_run.passed if corr_run else 0)),
                corrected_failed=int(
                    comp.get("corrected_failed", (corr_run.failed + corr_run.errors) if corr_run else 0)
                ),
                corrected_coverage=corr_run.coverage_percentage if corr_run else None,
                coverage_delta=comp.get("coverage_delta"),
                newly_passing_tests=list(comp.get("newly_passing_tests") or []),
                unchanged_passing_tests=list(comp.get("unchanged_passing_tests") or []),
                still_failing_tests=list(comp.get("still_failing_tests") or []),
                regressed_tests=list(comp.get("regressed_tests") or []),
                decision_reason=reason,
                learning_pattern_id=lp.id if lp else None,
                notes=[reason] if reason else [],
                created_at=r.created_at,
            )
        )
    return out
