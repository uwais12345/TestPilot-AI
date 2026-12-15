"""Tests for Phase 3 Docker execution, JUnit/Coverage parsing, debugging, fix verification, and self-learning."""

import json
import subprocess
from pathlib import Path

from app.models.entities import FixVerification, LearningPattern, TestResult, TestRun
from app.schemas.schemas import GroqDebugPayload, RunnerStatusResponse
from app.services.debugging_service import redact_secrets
from app.services.groq_client import GroqCallResult
from app.services.learning_service import (
    get_learning_stats,
    record_pattern_feedback,
    retrieve_relevant_patterns,
    store_verified_pattern,
)
from app.services.test_execution_service import build_docker_run_command, get_runner_status
from app.services.test_result_service import parse_coverage_json, parse_junit_xml


def test_docker_unavailable_handling(test_client, monkeypatch):
    client, _, _ = test_client

    monkeypatch.setattr(
        "app.services.test_execution_service.subprocess.run",
        lambda *args, **kwargs: (_ for _ in ()).throw(FileNotFoundError("docker missing")),
    )
    status_resp = client.get("/api/runner/status")
    assert status_resp.status_code == 200
    s_data = status_resp.json()
    assert s_data["docker_available"] is False
    assert s_data["image_ready"] is False

    demo = client.post("/api/projects/demo").json()
    run_resp = client.post(
        f"/api/projects/{demo['id']}/tests/run",
        json={"selected_test_ids": [], "include_existing_tests": True, "permission_granted": True},
    )
    assert run_resp.status_code == 503


def test_execution_permission_and_test_ownership_enforced(test_client, monkeypatch):
    client, _, _ = test_client
    demo = client.post("/api/projects/demo").json()

    # Without permission -> 403
    denied = client.post(
        f"/api/projects/{demo['id']}/tests/run",
        json={"selected_test_ids": [], "include_existing_tests": True, "permission_granted": False},
    )
    assert denied.status_code == 403

    # Cross-project / invalid test ID -> 400
    monkeypatch.setattr(
        "app.services.test_execution_service.get_runner_status",
        lambda: RunnerStatusResponse(
            docker_available=True,
            image_ready=True,
            runner_image="testpilot-runner:py312",
            unsupported_dependency_policy="test",
        ),
    )
    bad_id = client.post(
        f"/api/projects/{demo['id']}/tests/run",
        json={
            "selected_test_ids": ["nonexistent-test-id"],
            "include_existing_tests": False,
            "permission_granted": True,
        },
    )
    assert bad_id.status_code == 400


def test_controlled_docker_command_security_flags(tmp_path: Path):
    cmd = build_docker_run_command(
        container_name="testpilot-run-abc",
        staging_src=tmp_path / "src",
        staging_ai_tests=tmp_path / "ai_tests",
        staging_out=tmp_path / "out",
        test_targets=["/workspace/src/tests"],
    )
    joined = " ".join(cmd)
    assert "--network none" in joined
    assert "--memory 512m" in joined
    assert "--cpus 1" in joined
    assert "--pids-limit 64" in joined
    assert "--read-only" in joined
    assert "--cap-drop ALL" in joined
    assert "--security-opt no-new-privileges:true" in joined
    assert "--user 10001:10001" in joined
    assert "/workspace/src:ro" in joined
    assert "/workspace/ai_tests:ro" in joined
    assert "docker.sock" not in joined
    assert "GROQ_API_KEY" not in joined


def test_timeout_and_container_cleanup(test_client, monkeypatch):
    client, _, _ = test_client
    demo = client.post("/api/projects/demo").json()

    monkeypatch.setattr(
        "app.services.test_execution_service.get_runner_status",
        lambda: RunnerStatusResponse(
            docker_available=True,
            image_ready=True,
            runner_image="testpilot-runner:py312",
            unsupported_dependency_policy="test",
        ),
    )

    removed_containers: list[str] = []

    def fake_run(cmd, *args, **kwargs):
        if cmd[:2] == ["docker", "run"]:
            raise subprocess.TimeoutExpired(cmd=cmd, timeout=60)
        if cmd[:3] == ["docker", "rm", "-f"]:
            removed_containers.append(cmd[3])
            return subprocess.CompletedProcess(cmd, 0, "", "")
        return subprocess.CompletedProcess(cmd, 0, "", "")

    monkeypatch.setattr("app.services.test_execution_service.subprocess.run", fake_run)

    resp = client.post(
        f"/api/projects/{demo['id']}/tests/run",
        json={"selected_test_ids": [], "include_existing_tests": True, "permission_granted": True},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "timed_out"
    assert len(removed_containers) >= 1


def test_junit_xml_and_coverage_json_parsing(tmp_path: Path):
    junit_file = tmp_path / "junit.xml"
    junit_file.write_text(
        '<?xml version="1.0" encoding="utf-8"?>'
        '<testsuites><testsuite name="pytest" tests="4" failures="1" errors="1" skipped="1">'
        '<testcase classname="tests.test_calc" name="test_ok" time="0.01"/>'
        '<testcase classname="tests.test_calc" name="test_fail" time="0.02">'
        '<failure message="assert 30 == 40">AssertionError</failure></testcase>'
        '<testcase classname="tests.test_calc" name="test_err" time="0.01">'
        '<error message="ImportError">No module</error></testcase>'
        '<testcase classname="tests.test_calc" name="test_skip" time="0.00">'
        '<skipped message="skip reason"/></testcase>'
        "</testsuite></testsuites>",
        encoding="utf-8",
    )
    counts, results, err = parse_junit_xml(junit_file)
    assert err is None
    assert counts == {"total": 4, "passed": 1, "failed": 1, "skipped": 1, "errors": 1}
    assert len(results) == 4

    # Reject XXE DOCTYPE
    xxe_file = tmp_path / "xxe.xml"
    xxe_file.write_text('<!DOCTYPE foo><testsuite></testsuite>', encoding="utf-8")
    _, _, xxe_err = parse_junit_xml(xxe_file)
    assert xxe_err is not None and "DOCTYPE" in xxe_err

    # Coverage JSON excludes test files from source coverage
    cov_file = tmp_path / "coverage.json"
    cov_file.write_text(
        json.dumps(
            {
                "files": {
                    "/workspace/src/calculator.py": {
                        "executed_lines": [1, 2, 3],
                        "missing_lines": [4],
                        "summary": {"num_statements": 4, "covered_lines": 3},
                    },
                    "/workspace/src/tests/test_calculator.py": {
                        "executed_lines": [1, 2],
                        "missing_lines": [],
                        "summary": {"num_statements": 2, "covered_lines": 2},
                    },
                }
            }
        ),
        encoding="utf-8",
    )
    cov = parse_coverage_json(cov_file)
    assert cov.available is True
    assert cov.total_statements == 4
    assert cov.covered_statements == 3
    assert cov.total_percentage == 75.0
    assert [f.file_path for f in cov.files] == ["calculator.py"]


def test_secret_redaction_and_debugging_consent_and_patch_verification(test_client, monkeypatch):
    client, workspaces_dir, SessionLocal = test_client
    demo = client.post("/api/projects/demo").json()
    project_id = demo["id"]

    sample = 'API_KEY = "gsk_abcdef1234567890xyz"\nPASSWORD = "super_secret_value"'
    redacted = redact_secrets(sample)
    assert "gsk_abcdef1234567890xyz" not in redacted
    assert "super_secret_value" not in redacted

    # Seed baseline TestRun with one failing test
    with SessionLocal() as db:
        run = TestRun(
            id="baseline-run-1",
            project_id=project_id,
            status="failed",
            runner_type="docker",
            selected_test_ids_json="[]",
            include_existing_tests=True,
            total_tests=2,
            passed=1,
            failed=1,
            skipped=0,
            errors=0,
            coverage_percentage=50.0,
        )
        db.add(run)
        db.add(
            TestResult(
                id="res-pass",
                test_run_id="baseline-run-1",
                test_name="test_line_total",
                file_path="tests/test_calculator.py",
                status="passed",
                duration_ms=5,
            )
        )
        db.add(
            TestResult(
                id="res-fail",
                test_run_id="baseline-run-1",
                test_name="test_calculate_discount_percentage",
                file_path="tests/test_calculator.py",
                status="failed",
                duration_ms=5,
                failure_message="assert 30.0 == 40.0",
            )
        )
        db.commit()

    # Debugging without consent -> 403
    no_consent = client.post("/api/test-runs/baseline-run-1/debug", json={"source_sharing_consent": False})
    assert no_consent.status_code == 403

    # Debugging with consent -> validated proposal + diff
    fake_debug = GroqDebugPayload.model_validate(
        {
            "summary": "calculate_discount subtracts raw discount_percent instead of percentage.",
            "proposals": [
                {
                    "test_name": "test_calculate_discount_percentage",
                    "target_file": "calculator.py",
                    "root_cause": "Uses price - discount_percent.",
                    "assumptions": ["discount_percent is 0..100"],
                    "correction_strategy": "Multiply price by (1 - discount_percent / 100.0)",
                    "original_lines": ["    return round(price - discount_percent, 2)"],
                    "replacement_lines": ["    return round(price * (1 - discount_percent / 100.0), 2)"],
                }
            ],
        }
    )
    monkeypatch.setattr(
        "app.services.debugging_service.call_groq_structured",
        lambda **kwargs: GroqCallResult(
            data=fake_debug,
            model_used="openai/gpt-oss-120b",
            fallback_used=False,
            prompt_tokens=100,
            completion_tokens=80,
            latency_ms=250,
        ),
    )

    dbg_resp = client.post("/api/test-runs/baseline-run-1/debug", json={"source_sharing_consent": True})
    assert dbg_resp.status_code == 200
    proposal = dbg_resp.json()["proposals"][0]
    assert proposal["patch_syntax_valid"] is True
    assert "-    return round(price - discount_percent, 2)" in proposal["unified_diff"]

    # Verify-fix without approval -> 403
    no_appr = client.post(
        f"/api/projects/{project_id}/verify-fix",
        json={
            "approval_granted": False,
            "baseline_run_id": "baseline-run-1",
            "target_file": "calculator.py",
            "original_snippet": proposal["original_snippet"],
            "replacement_snippet": proposal["replacement_snippet"],
        },
    )
    assert no_appr.status_code == 403

    # Reject path traversal or test-file patching -> 400
    bad_target = client.post(
        f"/api/projects/{project_id}/verify-fix",
        json={
            "approval_granted": True,
            "baseline_run_id": "baseline-run-1",
            "target_file": "../outside.py",
            "original_snippet": "x",
            "replacement_snippet": "y",
        },
    )
    assert bad_target.status_code == 400

    test_target = client.post(
        f"/api/projects/{project_id}/verify-fix",
        json={
            "approval_granted": True,
            "baseline_run_id": "baseline-run-1",
            "target_file": "tests/test_calculator.py",
            "original_snippet": "assert",
            "replacement_snippet": "assert True #",
        },
    )
    assert test_target.status_code == 400

    # Mock sandbox execution returning all passing tests after patch
    from app.schemas.schemas import TestCaseResultResponse, TestRunResponse
    from datetime import datetime, timezone

    def fake_exec(db, project, selected_test_ids, include_existing_tests, permission_granted, source_overrides=None):
        assert source_overrides is not None and "calculator.py" in source_overrides
        assert "1 - discount_percent / 100.0" in source_overrides["calculator.py"]
        return TestRunResponse(
            id="corrected-run-1",
            project_id=project.id,
            status="passed",
            total_tests=2,
            passed=2,
            failed=0,
            skipped=0,
            errors=0,
            coverage_percentage=75.0,
            duration_ms=120,
            started_at=datetime.now(timezone.utc),
            results=[
                TestCaseResultResponse(
                    id="c1",
                    test_name="test_line_total",
                    file_path="tests/test_calculator.py",
                    status="passed",
                    duration_ms=5,
                ),
                TestCaseResultResponse(
                    id="c2",
                    test_name="test_calculate_discount_percentage",
                    file_path="tests/test_calculator.py",
                    status="passed",
                    duration_ms=5,
                ),
            ],
        )

    monkeypatch.setattr("app.services.fix_verification_service.execute_tests_in_sandbox", fake_exec)

    calc_before = (workspaces_dir / project_id / "calculator.py").read_text(encoding="utf-8")
    ver_resp = client.post(
        f"/api/projects/{project_id}/verify-fix",
        json={
            "approval_granted": True,
            "baseline_run_id": "baseline-run-1",
            "target_file": "calculator.py",
            "original_snippet": proposal["original_snippet"],
            "replacement_snippet": proposal["replacement_snippet"],
            "root_cause": proposal["root_cause"],
            "correction_strategy": proposal["correction_strategy"],
            "save_to_learning_memory": True,
        },
    )
    assert ver_resp.status_code == 200
    v_data = ver_resp.json()
    assert v_data["verification_status"] == "Verified for Tested Behaviour"
    assert v_data["source_integrity_verified"] is True
    assert v_data["coverage_delta"] == 25.0
    assert "tests/test_calculator.py::test_calculate_discount_percentage" in v_data["newly_passing_tests"]
    assert v_data["learning_pattern_id"] is not None

    # Original workspace file must remain unchanged
    calc_after = (workspaces_dir / project_id / "calculator.py").read_text(encoding="utf-8")
    assert calc_before == calc_after


def test_learning_memory_persistence_tfidf_retrieval_and_rejection(test_client):
    _, _, SessionLocal = test_client
    with SessionLocal() as db:
        # Empty DB returns empty retrieval
        assert retrieve_relevant_patterns(db, "calculate_discount percentage subtraction") == []
        stats_empty = get_learning_stats(db)
        assert stats_empty.total_verified_patterns == 0

        stored = store_verified_pattern(
            db=db,
            category="Logic Bug",
            pattern="Percentage discount subtracts raw discount_percent instead of percentage reduction",
            root_cause="price - discount_percent instead of price * (1 - discount_percent / 100.0)",
            correction_strategy="Compute percentage multiplier (1 - discount_percent / 100.0)",
            code_snippet="return round(price - discount_percent, 2)",
            verification_id="ver-1",
            baseline_failed_tests=2,
            corrected_failed_tests=0,
            verification_status="Verified for Tested Behaviour",
        )

        # Unverified pattern must never be stored
        try:
            store_verified_pattern(
                db=db,
                category="Logic Bug",
                pattern="unverified",
                root_cause="none",
                correction_strategy="none",
                code_snippet="x = 1",
                verification_id="ver-2",
                baseline_failed_tests=1,
                corrected_failed_tests=1,
                verification_status="Verification Failed",
            )
            raise AssertionError("Expected ValueError for unverified pattern")
        except ValueError:
            pass

        # Similar query retrieves pattern
        hits = retrieve_relevant_patterns(
            db,
            "def apply_discount(price, discount_percent): return price - discount_percent",
        )
        assert len(hits) == 1
        assert hits[0].id == stored.id
        assert hits[0].similarity_score >= 0.12

        # Rejecting pattern excludes it from future retrieval
        record_pattern_feedback(db, stored.id, "rejected")
        hits_after = retrieve_relevant_patterns(
            db,
            "def apply_discount(price, discount_percent): return price - discount_percent",
        )
        assert hits_after == []

        stats = get_learning_stats(db)
        assert stats.total_verified_patterns == 0
        assert stats.rejected_correction_count == 1
        assert stats.total_pattern_reuses == 1
