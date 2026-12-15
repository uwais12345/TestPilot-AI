"""Permission-controlled isolated Docker test runner for Phase 3.

Never executes untrusted code on the Windows host. Never modifies original
imported project files. Enforces explicit permission, fixed Docker commands,
bounded resources, and guaranteed temporary container/workspace cleanup.
"""

import json
import os
import shutil
import subprocess
import tempfile
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.models.entities import GeneratedTest, Project, TestResult, TestRun
from app.schemas.schemas import (
    CoverageReportResponse,
    RunnerStatusResponse,
    TestCaseResultResponse,
    TestRunResponse,
)
from app.services.test_result_service import (
    classify_test_origin,
    parse_coverage_json,
    parse_junit_xml,
)
from app.utils.path_safety import SecurityValidationError, is_ignored_dir, validate_relative_path

_UNSUPPORTED_DEP_POLICY = (
    "Untrusted project requirements.txt/pyproject.toml dependencies are never auto-installed. "
    "The runner image pre-installs Python 3.12, pytest, pytest-cov, coverage, requests, PyYAML, and pydantic. "
    "Projects requiring other third-party C extensions or private packages are reported as unsupported."
)


def get_runner_status() -> RunnerStatusResponse:
    """Inspect Docker engine connectivity and runner image readiness without host fallback."""
    security_profile: dict[str, str | int | bool] = {
        "network": "none",
        "memory_limit": settings.docker_memory_limit,
        "cpu_limit": settings.docker_cpu_limit,
        "pids_limit": settings.docker_pids_limit,
        "timeout_seconds": settings.docker_timeout_seconds,
        "run_as_non_root": True,
        "read_only_root_filesystem": True,
        "drop_all_capabilities": True,
        "no_new_privileges": True,
        "docker_socket_mounted": False,
        "host_credentials_exposed": False,
    }

    try:
        info_proc = subprocess.run(
            ["docker", "info", "--format", "{{.ServerVersion}}|{{.OSType}}"],
            capture_output=True,
            text=True,
            stdin=subprocess.DEVNULL,
            timeout=10,
            shell=False,
        )
    except OSError as exc:
        return RunnerStatusResponse(
            docker_available=False,
            image_ready=False,
            runner_image=settings.docker_runner_image,
            security_profile=security_profile,
            unsupported_dependency_policy=_UNSUPPORTED_DEP_POLICY,
            error=f"Docker CLI unavailable: {exc}",
        )
    except subprocess.TimeoutExpired:
        return RunnerStatusResponse(
            docker_available=False,
            image_ready=False,
            runner_image=settings.docker_runner_image,
            security_profile=security_profile,
            unsupported_dependency_policy=_UNSUPPORTED_DEP_POLICY,
            error="Docker Engine check timed out.",
        )

    if info_proc.returncode != 0:
        err = (info_proc.stderr or info_proc.stdout or "Docker Engine not reachable").strip()
        return RunnerStatusResponse(
            docker_available=False,
            image_ready=False,
            runner_image=settings.docker_runner_image,
            security_profile=security_profile,
            unsupported_dependency_policy=_UNSUPPORTED_DEP_POLICY,
            error=err,
        )

    parts = (info_proc.stdout or "").strip().split("|")
    docker_version = parts[0] if len(parts) > 0 and parts[0] else None
    os_type = parts[1] if len(parts) > 1 and parts[1] else None

    try:
        img_proc = subprocess.run(
            ["docker", "image", "inspect", settings.docker_runner_image],
            capture_output=True,
            text=True,
            stdin=subprocess.DEVNULL,
            timeout=10,
            shell=False,
        )
        image_ready = img_proc.returncode == 0
        img_err = None if image_ready else (
            f"Runner image '{settings.docker_runner_image}' not built yet. "
            "Run: docker build -t testpilot-runner:py312 -f backend/docker/Dockerfile.runner backend/docker"
        )
    except (OSError, subprocess.TimeoutExpired) as exc:
        image_ready = False
        img_err = f"Failed to inspect runner image: {exc}"

    return RunnerStatusResponse(
        docker_available=True,
        image_ready=image_ready,
        runner_image=settings.docker_runner_image,
        docker_version=docker_version,
        os_type=os_type,
        security_profile=security_profile,
        unsupported_dependency_policy=_UNSUPPORTED_DEP_POLICY,
        error=img_err,
    )


def _stage_project_files(
    workspace_root: Path,
    staging_src: Path,
    source_overrides: Optional[dict[str, str]] = None,
) -> None:
    """Safely copy non-ignored workspace files without symlinks into staging_src."""
    root_resolved = workspace_root.resolve()
    for dirpath, dirnames, filenames in os.walk(root_resolved, followlinks=False):
        dirnames[:] = sorted(d for d in dirnames if not is_ignored_dir(d))
        for fname in sorted(filenames):
            src_file = Path(dirpath) / fname
            if src_file.is_symlink():
                continue
            rel = src_file.resolve().relative_to(root_resolved)
            dest_file = staging_src / rel
            dest_file.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src_file, dest_file)

    if source_overrides:
        for rel_path, new_content in source_overrides.items():
            try:
                # Validate override target stays strictly inside staging_src
                validated = validate_relative_path(staging_src, rel_path)
            except SecurityValidationError as exc:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
            validated.parent.mkdir(parents=True, exist_ok=True)
            validated.write_text(new_content, encoding="utf-8")


def _discover_existing_test_targets(staging_src: Path) -> list[str]:
    targets: list[str] = []
    tests_dir = staging_src / "tests"
    if tests_dir.is_dir():
        targets.append("/workspace/src/tests")
        return targets
    for py_file in sorted(staging_src.rglob("test_*.py")):
        rel = py_file.relative_to(staging_src).as_posix()
        targets.append(f"/workspace/src/{rel}")
    return targets


def build_docker_run_command(
    container_name: str,
    staging_src: Path,
    staging_ai_tests: Path,
    staging_out: Path,
    test_targets: list[str],
) -> list[str]:
    """Construct fixed, hardened docker run CLI arguments without shell interpolation."""
    cmd = [
        "docker",
        "run",
        "--rm",
        "--name",
        container_name,
        "--network",
        "none",
        "--memory",
        settings.docker_memory_limit,
        "--memory-swap",
        settings.docker_memory_limit,
        "--cpus",
        str(settings.docker_cpu_limit),
        "--pids-limit",
        str(settings.docker_pids_limit),
        "--user",
        "10001:10001",
        "--read-only",
        "--cap-drop",
        "ALL",
        "--security-opt",
        "no-new-privileges:true",
        "--tmpfs",
        f"/tmp:rw,noexec,nosuid,size={settings.docker_tmpfs_size}",
        "-e",
        "PYTHONPATH=/workspace/src",
        "-e",
        "PYTHONDONTWRITEBYTECODE=1",
        "-e",
        "HOME=/tmp",
        "-e",
        "COVERAGE_FILE=/tmp/.coverage",
        "-v",
        f"{staging_src.resolve()}:/workspace/src:ro",
        "-v",
        f"{staging_ai_tests.resolve()}:/workspace/ai_tests:ro",
        "-v",
        f"{staging_out.resolve()}:/workspace/out:rw",
        settings.docker_runner_image,
        "-o",
        "cache_dir=/tmp/.pytest_cache",
        "--junitxml=/workspace/out/junit.xml",
        "--cov=/workspace/src",
        "--cov-config=/workspace/out/.coveragerc",
        "--cov-report=json:/workspace/out/coverage.json",
        "--tb=short",
        "-q",
    ]
    cmd.extend(test_targets)
    return cmd


def _remove_container_safely(container_name: str) -> None:
    try:
        subprocess.run(
            ["docker", "rm", "-f", container_name],
            capture_output=True,
            text=True,
            stdin=subprocess.DEVNULL,
            timeout=10,
            shell=False,
        )
    except (OSError, subprocess.TimeoutExpired):
        pass


def _generated_lookup_for_project(db: Optional[Session], project_id: str) -> tuple[set[str], set[str]]:
    if db is None:
        return set(), set()
    rows = list(
        db.scalars(select(GeneratedTest).where(GeneratedTest.project_id == project_id)).all()
    )
    file_names: set[str] = set()
    case_names: set[str] = set()
    for row in rows:
        if row.test_file_name:
            file_names.add(Path(row.test_file_name).name)
        try:
            cases = json.loads(row.test_cases_json or "[]")
            if isinstance(cases, list):
                for item in cases:
                    if isinstance(item, dict) and item.get("name"):
                        case_names.add(str(item["name"]))
        except ValueError:
            pass
    return file_names, case_names


def _run_to_schema(
    run: TestRun,
    results: list[TestResult],
    db: Optional[Session] = None,
) -> TestRunResponse:
    cov_report: Optional[CoverageReportResponse] = None
    if run.coverage_json:
        try:
            cov_report = CoverageReportResponse.model_validate(json.loads(run.coverage_json))
        except (ValueError, Exception):
            cov_report = None

    selected_ids: list[str] = []
    try:
        parsed_ids = json.loads(run.selected_test_ids_json)
        if isinstance(parsed_ids, list):
            selected_ids = [str(x) for x in parsed_ids]
    except ValueError:
        selected_ids = []

    gen_files, gen_cases = _generated_lookup_for_project(db, run.project_id)

    return TestRunResponse(
        id=run.id,
        project_id=run.project_id,
        status=run.status,
        runner_type=run.runner_type,
        selected_test_ids=selected_ids,
        include_existing_tests=run.include_existing_tests,
        total_tests=run.total_tests,
        passed=run.passed,
        failed=run.failed,
        skipped=run.skipped,
        errors=run.errors,
        coverage_percentage=run.coverage_percentage,
        coverage_report=cov_report,
        exit_code=run.exit_code,
        duration_ms=run.duration_ms,
        stdout_excerpt=run.stdout_excerpt,
        stderr_excerpt=run.stderr_excerpt,
        started_at=run.started_at,
        completed_at=run.completed_at,
        results=[
            TestCaseResultResponse(
                id=r.id,
                test_name=r.test_name,
                file_path=r.file_path,
                test_origin=classify_test_origin(r.file_path, r.test_name, gen_files, gen_cases),
                status=r.status,  # type: ignore[arg-type]
                duration_ms=r.duration_ms,
                failure_message=r.failure_message,
                traceback=r.traceback,
            )
            for r in results
        ],
    )


def execute_tests_in_sandbox(
    db: Session,
    project: Project,
    selected_test_ids: list[str],
    include_existing_tests: bool,
    permission_granted: bool,
    source_overrides: Optional[dict[str, str]] = None,
) -> TestRunResponse:
    """Execute selected existing and/or AI-generated tests inside an isolated Docker container."""
    if not permission_granted:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Explicit user execution permission is required before running tests in Docker.",
        )

    runner_status = get_runner_status()
    if not runner_status.docker_available or not runner_status.image_ready:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=runner_status.error or "Isolated Docker test runner is unavailable.",
        )

    workspace_root = Path(project.workspace_path)
    if not workspace_root.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project workspace not found.")

    # Validate every selected generated test belongs to this project
    selected_tests: list[GeneratedTest] = []
    if selected_test_ids:
        rows = list(
            db.scalars(
                select(GeneratedTest).where(
                    GeneratedTest.project_id == project.id,
                    GeneratedTest.id.in_(selected_test_ids),
                )
            ).all()
        )
        found_ids = {r.id for r in rows}
        missing = [tid for tid in selected_test_ids if tid not in found_ids]
        if missing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid or cross-project generated test IDs: {missing}",
            )
        selected_tests = rows

    run_id = str(uuid.uuid4())
    container_name = f"testpilot-run-{run_id[:12]}"
    started_at = datetime.now(timezone.utc)
    t0 = time.perf_counter()

    staging_root = Path(tempfile.mkdtemp(prefix="testpilot_exec_"))
    staging_src = staging_root / "src"
    staging_ai_tests = staging_root / "ai_tests"
    staging_out = staging_root / "out"
    staging_src.mkdir(parents=True, exist_ok=True)
    staging_ai_tests.mkdir(parents=True, exist_ok=True)
    staging_out.mkdir(parents=True, exist_ok=True)

    try:
        _stage_project_files(workspace_root, staging_src, source_overrides=source_overrides)

        # Write selected generated tests into isolated ai_tests/suite_XX/test_*.py so pytest collects them
        for idx, gen in enumerate(selected_tests):
            safe_fname = Path(gen.test_file_name).name
            if not safe_fname.startswith("test_"):
                safe_fname = f"test_{safe_fname}"
            suite_dir = staging_ai_tests / f"suite_{idx:02d}"
            suite_dir.mkdir(parents=True, exist_ok=True)
            (suite_dir / safe_fname).write_text(gen.test_code, encoding="utf-8")

        # Write .coveragerc omitting test directories
        coveragerc = staging_out / ".coveragerc"
        coveragerc.write_text(
            "[run]\nomit =\n    */tests/*\n    */test_*.py\n    /workspace/ai_tests/*\n",
            encoding="utf-8",
        )

        test_targets: list[str] = []
        if include_existing_tests:
            test_targets.extend(_discover_existing_test_targets(staging_src))
        if selected_tests:
            test_targets.append("/workspace/ai_tests")

        if not test_targets:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No existing tests or generated test suites were selected for execution.",
            )

        cmd = build_docker_run_command(
            container_name=container_name,
            staging_src=staging_src,
            staging_ai_tests=staging_ai_tests,
            staging_out=staging_out,
            test_targets=test_targets,
        )

        timed_out = False
        exit_code: Optional[int] = None
        stdout_text = ""
        stderr_text = ""

        try:
            proc = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                stdin=subprocess.DEVNULL,
                timeout=settings.docker_timeout_seconds,
                shell=False,
            )
            exit_code = proc.returncode
            stdout_text = (proc.stdout or "")[:8000]
            stderr_text = (proc.stderr or "")[:4000]
        except subprocess.TimeoutExpired as exc:
            timed_out = True
            stdout_text = ((exc.stdout or b"") if isinstance(exc.stdout, bytes) else (exc.stdout or ""))
            if isinstance(stdout_text, bytes):
                stdout_text = stdout_text.decode("utf-8", errors="replace")
            stderr_text = f"Container execution timed out after {settings.docker_timeout_seconds}s."
            _remove_container_safely(container_name)
        except OSError as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Failed to invoke Docker runner: {exc}",
            ) from exc

        duration_ms = int((time.perf_counter() - t0) * 1000)
        completed_at = datetime.now(timezone.utc)

        junit_counts, parsed_results, junit_err = parse_junit_xml(staging_out / "junit.xml")
        cov_report = parse_coverage_json(staging_out / "coverage.json")

        # Determine honest run status (never treat failed collection/timeout as 0 bugs)
        if timed_out:
            run_status = "timed_out"
        elif junit_err or junit_counts["total"] == 0 and exit_code not in (0, 5):
            run_status = "error"
            if junit_err and not stderr_text:
                stderr_text = junit_err
        elif junit_counts["errors"] > 0 or junit_counts["failed"] > 0:
            run_status = "failed"
        else:
            run_status = "passed"

        run_row = TestRun(
            id=run_id,
            project_id=project.id,
            status=run_status,
            runner_type="docker",
            selected_test_ids_json=json.dumps(selected_test_ids),
            include_existing_tests=include_existing_tests,
            total_tests=junit_counts["total"],
            passed=junit_counts["passed"],
            failed=junit_counts["failed"],
            skipped=junit_counts["skipped"],
            errors=junit_counts["errors"],
            coverage_percentage=cov_report.total_percentage if cov_report.available else None,
            coverage_json=cov_report.model_dump_json(),
            exit_code=exit_code,
            duration_ms=duration_ms,
            stdout_excerpt=stdout_text or None,
            stderr_excerpt=stderr_text or None,
            started_at=started_at,
            completed_at=completed_at,
        )
        db.add(run_row)

        result_rows: list[TestResult] = []
        for item in parsed_results:
            r_row = TestResult(
                id=item.id,
                test_run_id=run_id,
                test_name=item.test_name,
                file_path=item.file_path,
                status=item.status,
                duration_ms=item.duration_ms,
                failure_message=item.failure_message,
                traceback=item.traceback,
            )
            db.add(r_row)
            result_rows.append(r_row)

        db.commit()
        return _run_to_schema(run_row, result_rows, db=db)
    finally:
        _remove_container_safely(container_name)
        shutil.rmtree(staging_root, ignore_errors=True)


def list_project_test_runs(db: Session, project_id: str) -> list[TestRunResponse]:
    """List test execution runs for a project ordered newest first."""
    runs = list(
        db.scalars(
            select(TestRun)
            .where(TestRun.project_id == project_id)
            .order_by(TestRun.started_at.desc())
        ).all()
    )
    out: list[TestRunResponse] = []
    for run in runs:
        results = list(
            db.scalars(select(TestResult).where(TestResult.test_run_id == run.id)).all()
        )
        out.append(_run_to_schema(run, results, db=db))
    return out


def get_test_run_or_404(db: Session, test_run_id: str) -> TestRunResponse:
    """Fetch a single test execution run with its per-test outcomes."""
    run = db.get(TestRun, test_run_id)
    if not run:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Test run not found.")
    results = list(
        db.scalars(select(TestResult).where(TestResult.test_run_id == run.id)).all()
    )
    return _run_to_schema(run, results, db=db)
