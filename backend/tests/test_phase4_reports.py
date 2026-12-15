"""Tests for Phase 4 consolidated quality report generation and export."""

import json
from app.models.entities import FixVerification, TestResult, TestRun
from app.services.learning_service import store_verified_pattern


def test_quality_report_handles_missing_analysis_and_execution_gracefully(test_client):
    client, _, _ = test_client
    demo = client.post("/api/projects/demo").json()
    pid = demo["id"]

    resp = client.get(f"/api/projects/{pid}/report")
    assert resp.status_code == 200
    data = resp.json()
    assert data["project_overview"]["project_id"] == pid
    assert data["static_analysis"]["available"] is False
    assert data["ai_analysis"]["available"] is False
    assert data["automated_testing"]["available"] is False
    assert data["coverage"]["available"] is False
    assert data["fix_verification"]["available"] is False

    # Unsupported export format rejected
    bad_fmt = client.get(f"/api/projects/{pid}/report/export", params={"format": "exe"})
    assert bad_fmt.status_code == 400


def test_quality_report_aggregates_persisted_records_and_exports_safely(test_client):
    client, workspaces_dir, SessionLocal = test_client
    demo = client.post("/api/projects/demo").json()
    pid = demo["id"]

    # Run Phase 1 static analysis
    static_resp = client.post(f"/api/projects/{pid}/analyze")
    assert static_resp.status_code == 200

    # Persist baseline + corrected test run + fix verification + learning pattern
    with SessionLocal() as db:
        base_run = TestRun(
            id="rep-base-1",
            project_id=pid,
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
            coverage_json=json.dumps({"available": True, "total_percentage": 50.0, "total_statements": 10, "covered_statements": 5, "files": []}),
        )
        corr_run = TestRun(
            id="rep-corr-1",
            project_id=pid,
            status="passed",
            runner_type="docker",
            selected_test_ids_json="[]",
            include_existing_tests=True,
            total_tests=2,
            passed=2,
            failed=0,
            skipped=0,
            errors=0,
            coverage_percentage=60.0,
            coverage_json=json.dumps({"available": True, "total_percentage": 60.0, "total_statements": 10, "covered_statements": 6, "files": []}),
        )
        db.add(base_run)
        db.add(corr_run)
        db.add(
            TestResult(
                id="tr-corr-1",
                test_run_id="rep-corr-1",
                test_name="test_calculate_discount_percentage",
                file_path="tests/test_calculator.py",
                status="passed",
                duration_ms=4,
            )
        )
        db.add(
            FixVerification(
                id="fv-1",
                project_id=pid,
                target_file="calculator.py",
                baseline_run_id="rep-base-1",
                corrected_run_id="rep-corr-1",
                proposed_diff="--- a/calculator.py\n+++ b/calculator.py\n-    return round(price - discount_percent, 2)\n+    return round(price * (1 - discount_percent / 100.0), 2)",
                verification_status="Verified for Tested Behaviour",
                source_integrity_verified=True,
                comparison_json=json.dumps(
                    {
                        "baseline_passed": 1,
                        "baseline_failed": 1,
                        "corrected_passed": 2,
                        "corrected_failed": 0,
                        "newly_passing_tests": ["tests/test_calculator.py::test_calculate_discount_percentage"],
                        "regressed_tests": [],
                        "coverage_delta": 10.0,
                    }
                ),
            )
        )
        store_verified_pattern(
            db=db,
            category="Logic Bug",
            pattern="Logic Bug in calculator.py",
            root_cause="Raw subtraction instead of percentage",
            correction_strategy="Multiply by (1 - discount_percent / 100.0)",
            code_snippet="return round(price - discount_percent, 2)",
            verification_id="fv-1",
            baseline_failed_tests=1,
            corrected_failed_tests=0,
            verification_status="Verified for Tested Behaviour",
        )
        db.commit()

    rep_resp = client.get(f"/api/projects/{pid}/report")
    assert rep_resp.status_code == 200
    rep = rep_resp.json()
    assert rep["static_analysis"]["available"] is True
    assert rep["static_analysis"]["total_findings"] > 0
    assert rep["automated_testing"]["test_run_id"] == "rep-base-1"
    assert rep["automated_testing"]["passed"] == 1
    assert rep["automated_testing"]["failed"] == 1
    assert rep["coverage"]["total_percentage"] == 50.0
    assert rep["fix_verification"]["available"] is True
    assert rep["fix_verification"]["baseline_passed"] == 1
    assert rep["fix_verification"]["corrected_passed"] == 2
    assert rep["fix_verification"]["corrected_coverage"] == 60.0
    assert rep["fix_verification"]["verification_status"] == "Verified for Tested Behaviour"
    assert rep["self_learning"]["total_verified_patterns"] == 1
    assert str(workspaces_dir) not in json.dumps(rep)

    # Export Markdown
    md_resp = client.get(f"/api/projects/{pid}/report/export", params={"format": "markdown"})
    assert md_resp.status_code == 200
    assert "text/markdown" in md_resp.headers["content-type"]
    assert "# TestPilot AI — Consolidated Software Quality Report" in md_resp.text
    assert str(workspaces_dir) not in md_resp.text

    # Export JSON
    json_resp = client.get(f"/api/projects/{pid}/report/export", params={"format": "json"})
    assert json_resp.status_code == 200
    assert "application/json" in json_resp.headers["content-type"]
    assert json.loads(json_resp.text)["project_overview"]["project_id"] == pid

    # Cross-project run ID rejected
    other = client.post("/api/projects/demo").json()
    bad_run = client.get(f"/api/projects/{other['id']}/report", params={"test_run_id": "rep-base-1"})
    assert bad_run.status_code == 404
