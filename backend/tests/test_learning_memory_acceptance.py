"""Mandatory acceptance tests for dynamic Learning Memory creation, eligibility, deduplication,
cross-project TF-IDF retrieval, prompt injection, and SQLite persistence across restarts."""

import io
import json
import zipfile
from datetime import datetime, timezone

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.config import settings
from app.database import Base, get_db
from app.main import app
from app.models.entities import TestResult, TestRun
from app.schemas.schemas import (
    GroqAIAnalysisPayload,
    GroqDebugPayload,
    TestCaseResultResponse,
    TestRunResponse,
)
from app.services.groq_client import GroqCallResult


def _zip_bytes(files: dict[str, str]) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        for path, content in files.items():
            zf.writestr(path, content)
    return buf.getvalue()


def _seed_failed_run(SessionLocal, project_id: str, run_id: str, test_name: str, file_path: str) -> None:
    with SessionLocal() as db:
        db.add(
            TestRun(
                id=run_id,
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
                started_at=datetime.now(timezone.utc),
            )
        )
        db.add(
            TestResult(
                id=f"{run_id}-pass",
                test_run_id=run_id,
                test_name="test_smoke",
                file_path=file_path,
                status="passed",
                duration_ms=5,
            )
        )
        db.add(
            TestResult(
                id=f"{run_id}-fail",
                test_run_id=run_id,
                test_name=test_name,
                file_path=file_path,
                status="failed",
                duration_ms=5,
                failure_message="AssertionError",
            )
        )
        db.commit()


def test_full_learning_lifecycle_distinct_bugs_dedup_retrieval_and_restart(tmp_path, monkeypatch):
    db_file = tmp_path / "learning_lifecycle.db"
    ws_dir = tmp_path / "workspaces"
    ws_dir.mkdir(parents=True, exist_ok=True)
    monkeypatch.setattr(settings, "workspaces_dir", ws_dir)

    engine = create_engine(f"sqlite:///{db_file}", connect_args={"check_same_thread": False})
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    def _override_db():
        db = SessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = _override_db
    try:
        client = TestClient(app)

        # 1. Empty database: zero patterns
        assert client.get("/api/learning/patterns").json() == []
        stats0 = client.get("/api/learning/stats").json()
        assert stats0["total_verified_patterns"] == 0
        assert stats0["rejected_correction_count"] == 0
        assert stats0["total_pattern_reuses"] == 0

        # Create 3 distinct projects with different defect categories
        p1 = client.post(
            "/api/projects/upload",
            files={"file": ("arith_proj.zip", _zip_bytes({
                "calc.py": "def calc_discount(price: float, pct: float) -> float:\n    return round(price - pct, 2)\n",
                "tests/test_calc.py": "from calc import calc_discount\ndef test_smoke(): assert True\ndef test_disc(): assert calc_discount(50, 20) == 40.0\n",
            }), "application/zip")},
        ).json()
        p2 = client.post(
            "/api/projects/upload",
            files={"file": ("valid_proj.zip", _zip_bytes({
                "orders.py": "def set_qty(q: int) -> int:\n    return q\n",
                "tests/test_orders.py": "def test_smoke(): assert True\ndef test_neg(): assert False\n",
            }), "application/zip")},
        ).json()
        p3 = client.post(
            "/api/projects/upload",
            files={"file": ("offbyone_proj.zip", _zip_bytes({
                "paging.py": "def last_items(items: list[int], n: int) -> list[int]:\n    out = []\n    for i in range(n + 1):\n        out.append(items[i])\n    return out\n",
                "tests/test_paging.py": "def test_smoke(): assert True\ndef test_obo(): assert False\n",
            }), "application/zip")},
        ).json()

        _seed_failed_run(SessionLocal, p1["id"], "run-p1", "test_disc", "tests/test_calc.py")
        _seed_failed_run(SessionLocal, p2["id"], "run-p2", "test_neg", "tests/test_orders.py")
        _seed_failed_run(SessionLocal, p3["id"], "run-p3", "test_obo", "tests/test_paging.py")

        # Mock sandbox execution so newly_passing == 1 and 0 regressions
        def _passing_sandbox(db, project, selected_test_ids, include_existing_tests, permission_granted, source_overrides=None):
            return TestRunResponse(
                id=f"corr-{project.id[:8]}",
                project_id=project.id,
                status="passed",
                total_tests=2,
                passed=2,
                failed=0,
                skipped=0,
                errors=0,
                coverage_percentage=90.0,
                duration_ms=50,
                started_at=datetime.now(timezone.utc),
                results=[
                    TestCaseResultResponse(id="a", test_name="test_smoke", file_path="tests/t.py", status="passed", duration_ms=2),
                    TestCaseResultResponse(
                        id="b",
                        test_name={"run-p1": "test_disc", "run-p2": "test_neg", "run-p3": "test_obo"}.get(
                            f"run-p{1 if project.id == p1['id'] else 2 if project.id == p2['id'] else 3}", "test_disc"
                        ),
                        file_path="tests/t.py",
                        status="passed",
                        duration_ms=2,
                    ),
                ],
            )

        # Map exact baseline test names per project inside mock
        test_name_map = {p1["id"]: ("test_disc", "tests/test_calc.py"), p2["id"]: ("test_neg", "tests/test_orders.py"), p3["id"]: ("test_obo", "tests/test_paging.py")}

        def _accurate_passing_sandbox(db, project, selected_test_ids, include_existing_tests, permission_granted, source_overrides=None):
            tname, tfile = test_name_map[project.id]
            return TestRunResponse(
                id=f"corr-{project.id[:8]}",
                project_id=project.id,
                status="passed",
                total_tests=2,
                passed=2,
                failed=0,
                skipped=0,
                errors=0,
                coverage_percentage=90.0,
                duration_ms=50,
                started_at=datetime.now(timezone.utc),
                results=[
                    TestCaseResultResponse(id="a", test_name="test_smoke", file_path=tfile, status="passed", duration_ms=2),
                    TestCaseResultResponse(id="b", test_name=tname, file_path=tfile, status="passed", duration_ms=2),
                ],
            )

        monkeypatch.setattr("app.services.fix_verification_service.execute_tests_in_sandbox", _accurate_passing_sandbox)

        # 2. First unique verified correction -> 1 pattern
        v1 = client.post(
            f"/api/projects/{p1['id']}/verify-fix",
            json={
                "approval_granted": True,
                "baseline_run_id": "run-p1",
                "target_file": "calc.py",
                "original_snippet": "    return round(price - pct, 2)",
                "replacement_snippet": "    return round(price * (1 - pct / 100.0), 2)",
                "bug_category": "Arithmetic Error",
                "root_cause": "Subtracts raw discount percentage from price instead of percentage reduction.",
                "correction_strategy": "Multiply price by (1 - pct / 100.0) and round.",
                "save_to_learning_memory": True,
            },
        )
        assert v1.status_code == 200
        assert v1.json()["learning_pattern_id"] is not None
        assert client.get("/api/learning/stats").json()["total_verified_patterns"] == 1

        # 3. Second unique verified correction (Validation) -> 2 patterns
        v2 = client.post(
            f"/api/projects/{p2['id']}/verify-fix",
            json={
                "approval_granted": True,
                "baseline_run_id": "run-p2",
                "target_file": "orders.py",
                "original_snippet": "    return q",
                "replacement_snippet": "    if q < 0:\n        raise ValueError('negative')\n    return q",
                "bug_category": "Input Validation",
                "root_cause": "Missing negative quantity validation guard before returning order quantity.",
                "correction_strategy": "Raise ValueError when input quantity is negative.",
                "save_to_learning_memory": True,
            },
        )
        assert v2.status_code == 200
        assert client.get("/api/learning/stats").json()["total_verified_patterns"] == 2

        # 4. Third unique verified correction (Off-by-One) -> 3 patterns
        v3 = client.post(
            f"/api/projects/{p3['id']}/verify-fix",
            json={
                "approval_granted": True,
                "baseline_run_id": "run-p3",
                "target_file": "paging.py",
                "original_snippet": "    for i in range(n + 1):\n        out.append(items[i])",
                "replacement_snippet": "    for i in range(n):\n        out.append(items[i])",
                "bug_category": "Off-by-One Error",
                "root_cause": "Loop iterates range(n + 1) causing IndexError off-by-one boundary overflow.",
                "correction_strategy": "Iterate over range(n) without + 1.",
                "save_to_learning_memory": True,
            },
        )
        assert v3.status_code == 200
        assert client.get("/api/learning/stats").json()["total_verified_patterns"] == 3

        # 5. Duplicate correction (same defect with renamed variables) -> stays 3 patterns
        p_dup = client.post(
            "/api/projects/upload",
            files={"file": ("dup_arith.zip", _zip_bytes({
                "billing.py": "def apply_sale(cost: float, rate: float) -> float:\n    return round(cost - rate, 2)\n",
                "tests/test_billing.py": "def test_smoke(): assert True\ndef test_sale(): assert False\n",
            }), "application/zip")},
        ).json()
        _seed_failed_run(SessionLocal, p_dup["id"], "run-dup", "test_sale", "tests/test_billing.py")
        test_name_map[p_dup["id"]] = ("test_sale", "tests/test_billing.py")
        v_dup = client.post(
            f"/api/projects/{p_dup['id']}/verify-fix",
            json={
                "approval_granted": True,
                "baseline_run_id": "run-dup",
                "target_file": "billing.py",
                "original_snippet": "    return round(cost - rate, 2)",
                "replacement_snippet": "    return round(cost * (1 - rate / 100.0), 2)",
                "bug_category": "Arithmetic Error",
                "root_cause": "Subtracts raw discount percentage from price instead of percentage reduction.",
                "correction_strategy": "Multiply cost by (1 - rate / 100.0) and round.",
                "save_to_learning_memory": True,
            },
        )
        assert v_dup.status_code == 200
        assert client.get("/api/learning/stats").json()["total_verified_patterns"] == 3

        # 6. Failed correction -> must NOT create a trusted pattern
        def _still_failing_sandbox(db, project, selected_test_ids, include_existing_tests, permission_granted, source_overrides=None):
            return TestRunResponse(
                id="corr-fail",
                project_id=project.id,
                status="failed",
                total_tests=2,
                passed=1,
                failed=1,
                skipped=0,
                errors=0,
                coverage_percentage=50.0,
                duration_ms=40,
                started_at=datetime.now(timezone.utc),
                results=[
                    TestCaseResultResponse(id="a", test_name="test_smoke", file_path="tests/test_calc.py", status="passed", duration_ms=2),
                    TestCaseResultResponse(id="b", test_name="test_disc", file_path="tests/test_calc.py", status="failed", duration_ms=2),
                ],
            )

        monkeypatch.setattr("app.services.fix_verification_service.execute_tests_in_sandbox", _still_failing_sandbox)
        v_fail = client.post(
            f"/api/projects/{p1['id']}/verify-fix",
            json={
                "approval_granted": True,
                "baseline_run_id": "run-p1",
                "target_file": "calc.py",
                "original_snippet": "    return round(price - pct, 2)",
                "replacement_snippet": "    return round(price - pct - 1, 2)",
                "bug_category": "Arithmetic Error",
                "save_to_learning_memory": True,
            },
        )
        assert v_fail.status_code == 200
        assert v_fail.json()["verification_status"] == "Verification Failed"
        assert v_fail.json()["learning_pattern_id"] is None
        assert client.get("/api/learning/stats").json()["total_verified_patterns"] == 3

        # 7. Cross-project knowledge reuse in AI analysis & debugging (different filename + var names)
        captured_prompts: list[str] = []

        def _fake_groq(system_prompt, user_prompt, response_model, **kwargs):
            captured_prompts.append(user_prompt)
            if response_model is GroqAIAnalysisPayload:
                return GroqCallResult(
                    data=GroqAIAnalysisPayload.model_validate({
                        "summary": "Detected defect.",
                        "findings": [{
                            "file_path": "checkout.py" if "checkout.py" in user_prompt else "strings.py",
                            "line_number": 2,
                            "issue_type": "Logic Bug",
                            "severity": "High",
                            "title": "Sample finding",
                            "root_cause": "Root cause text",
                            "impact": "Impact text",
                            "fix_suggestion": "Fix suggestion text",
                            "confidence": "High",
                        }],
                    }),
                    model_used="openai/gpt-oss-120b",
                    fallback_used=False,
                    prompt_tokens=100,
                    completion_tokens=60,
                    latency_ms=100,
                )
            return GroqCallResult(
                data=GroqDebugPayload.model_validate({
                    "summary": "Debug summary.",
                    "proposals": [{
                        "test_name": "test_checkout",
                        "target_file": "checkout.py",
                        "category": "Arithmetic Error",
                        "root_cause": "Raw subtraction instead of percentage reduction.",
                        "correction_strategy": "Use percentage multiplier.",
                        "original_lines": ["    return round(amount - rate, 2)"],
                        "replacement_lines": ["    return round(amount * (1 - rate / 100), 2)"],
                    }],
                }),
                model_used="openai/gpt-oss-120b",
                fallback_used=False,
                prompt_tokens=90,
                completion_tokens=50,
                latency_ms=90,
            )

        monkeypatch.setattr("app.services.ai_analysis_service.call_groq_structured", _fake_groq)
        monkeypatch.setattr("app.services.debugging_service.call_groq_structured", _fake_groq)

        p_similar = client.post(
            "/api/projects/upload",
            files={"file": ("new_checkout.zip", _zip_bytes({
                "checkout.py": "def final_sale(amount: float, rate: float) -> float:\n    return round(amount - rate, 2)\n",
                "tests/test_checkout.py": "def test_smoke(): assert True\ndef test_checkout(): assert False\n",
            }), "application/zip")},
        ).json()
        ai_sim = client.post(f"/api/projects/{p_similar['id']}/ai-analyze", json={"source_sharing_consent": True})
        assert ai_sim.status_code == 200
        sim_hits = ai_sim.json()["retrieved_patterns"]
        assert len(sim_hits) >= 1
        assert any(h["category"] == "Arithmetic Error" for h in sim_hits)
        assert "Advisory Verified Patterns From Learning Memory" in captured_prompts[-1]
        assert "Multiply cost by" in captured_prompts[-1] or "percentage" in captured_prompts[-1]
        reuses_after_sim = client.get("/api/learning/stats", params={"project_id": p_similar["id"]}).json()
        assert reuses_after_sim["total_pattern_reuses"] == len(sim_hits)
        assert reuses_after_sim["patterns_retrieved_in_latest_analysis"] == len(sim_hits)

        # Debugging prompt also receives retrieved learning patterns
        _seed_failed_run(SessionLocal, p_similar["id"], "run-sim", "test_checkout", "tests/test_checkout.py")
        dbg_sim = client.post("/api/test-runs/run-sim/debug", json={"source_sharing_consent": True})
        assert dbg_sim.status_code == 200
        assert "Advisory Verified Patterns From Learning Memory" in captured_prompts[-1]
        reuses_after_dbg = client.get("/api/learning/stats").json()["total_pattern_reuses"]
        assert reuses_after_dbg > reuses_after_sim["total_pattern_reuses"]

        # 8. Unrelated bug in another project -> NO irrelevant retrieval & reuse counter unchanged
        p_unrelated = client.post(
            "/api/projects/upload",
            files={"file": ("strings_proj.zip", _zip_bytes({
                "strings.py": "def slugify(text: str) -> str:\n    return text.strip().lower().replace(' ', '-')\n",
            }), "application/zip")},
        ).json()
        ai_unrel = client.post(f"/api/projects/{p_unrelated['id']}/ai-analyze", json={"source_sharing_consent": True})
        assert ai_unrel.status_code == 200
        assert ai_unrel.json()["retrieved_patterns"] == []
        assert client.get("/api/learning/stats").json()["total_pattern_reuses"] == reuses_after_dbg

        # 9. Rejected correction excluded from future retrieval
        pats = client.get("/api/learning/patterns").json()
        arith_pat = next(p for p in pats if p["category"] == "Arithmetic Error")
        fb = client.post(f"/api/learning/{arith_pat['id']}/feedback", json={"feedback": "rejected"})
        assert fb.status_code == 200
        assert fb.json()["user_feedback"] == "rejected"
        stats_rej = client.get("/api/learning/stats").json()
        assert stats_rej["total_verified_patterns"] == 2
        assert stats_rej["rejected_correction_count"] == 1

        # Re-run AI on p_similar -> rejected pattern must NOT be retrieved
        ai_sim2 = client.post(f"/api/projects/{p_similar['id']}/ai-analyze", json={"source_sharing_consent": True})
        assert all(h["id"] != arith_pat["id"] for h in ai_sim2.json()["retrieved_patterns"])

        # Quality report reflects persisted learning stats & fix verification
        rep = client.get(f"/api/projects/{p1['id']}/report").json()
        assert rep["self_learning"]["total_verified_patterns"] == 2
        assert rep["self_learning"]["rejected_correction_count"] == 1
        assert len(rep["self_learning"]["stored_patterns"]) == 3

        # List fix verifications endpoint preserves evidence for UI reload
        fv_list = client.get(f"/api/projects/{p1['id']}/fix-verifications").json()
        assert len(fv_list) >= 1
    finally:
        app.dependency_overrides.clear()
        engine.dispose()

    # 10. Simulate full backend restart with fresh SQLAlchemy Engine & SessionLocal on same SQLite file
    engine_restarted = create_engine(f"sqlite:///{db_file}", connect_args={"check_same_thread": False})
    SessionRestarted = sessionmaker(autocommit=False, autoflush=False, bind=engine_restarted)

    def _override_restarted():
        db = SessionRestarted()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = _override_restarted
    try:
        restarted_client = TestClient(app)
        pats_after_restart = restarted_client.get("/api/learning/patterns").json()
        stats_after_restart = restarted_client.get("/api/learning/stats").json()
        assert len(pats_after_restart) == 3
        assert stats_after_restart["total_verified_patterns"] == 2
        assert stats_after_restart["rejected_correction_count"] == 1
        assert stats_after_restart["total_pattern_reuses"] >= 1
    finally:
        app.dependency_overrides.clear()
        engine_restarted.dispose()
