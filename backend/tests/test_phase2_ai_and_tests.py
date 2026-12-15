"""Tests for Phase 2 Groq AI integration, structured JSON validation, and Pytest generation."""

import ast
import json
from pathlib import Path

import pytest

from app.config import settings
from app.models.entities import AIAnalysis, AIFinding, GeneratedTest
from app.schemas.schemas import GroqAIAnalysisPayload
from app.services.exceptions import GroqServiceError
from app.services.groq_client import call_groq_structured


def test_ai_status_never_exposes_api_key(test_client, monkeypatch):
    client, _, _ = test_client
    from pydantic import SecretStr

    fake_secret = "gsk_super_secret_test_value_1234567890"
    monkeypatch.setattr(settings, "groq_api_key", SecretStr(fake_secret))

    # Avoid live network call inside unit test without affecting FastAPI TestClient
    class _FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def get(self, *args, **kwargs):
            return type(
                "Resp",
                (),
                {"status_code": 200, "json": lambda s: {"data": [{"id": "openai/gpt-oss-120b"}]}},
            )()

    monkeypatch.setattr("app.services.groq_client.httpx.Client", _FakeClient)

    resp = client.get("/api/ai/status")
    assert resp.status_code == 200
    body_text = resp.text
    assert fake_secret not in body_text
    data = resp.json()
    assert data["configured"] is True
    assert data["connected"] is True
    assert "openai/gpt-oss-120b" in data["available_models"]


def test_groq_structured_json_repair_and_fallback(monkeypatch):
    from pydantic import SecretStr

    monkeypatch.setattr(settings, "groq_api_key", SecretStr("gsk_unit_test_dummy"))
    monkeypatch.setattr(settings, "groq_model", "primary-model")
    monkeypatch.setattr(settings, "groq_fallback_model", "fallback-model")

    calls: list[str] = []

    def fake_single(api_key, model, messages, temperature, max_tokens, use_json_mode=True):
        calls.append(model)
        # First call returns invalid schema (missing summary), repair call fixes it
        if len(calls) == 1:
            return json.dumps({"findings": []}), 10, 5
        return json.dumps({"summary": "Repaired valid summary.", "findings": []}), 12, 8

    monkeypatch.setattr("app.services.groq_client._single_completion", fake_single)

    res = call_groq_structured("sys", "usr", GroqAIAnalysisPayload)
    assert res.data.summary == "Repaired valid summary."
    assert res.model_used == "primary-model"
    assert res.prompt_tokens == 22
    assert res.completion_tokens == 13

    # Test fallback when primary raises GroqServiceError
    calls.clear()

    def fake_fallback(api_key, model, messages, temperature, max_tokens, use_json_mode=True):
        calls.append(model)
        if model == "primary-model":
            raise GroqServiceError("HTTP 503 temporary outage")
        return json.dumps({"summary": "Fallback succeeded.", "findings": []}), 15, 10

    monkeypatch.setattr("app.services.groq_client._single_completion", fake_fallback)
    res_fb = call_groq_structured("sys", "usr", GroqAIAnalysisPayload)
    assert res_fb.model_used == "fallback-model"
    assert res_fb.fallback_used is True
    assert res_fb.data.summary == "Fallback succeeded."


def test_ai_analysis_filters_hallucinated_paths_and_persists_to_sqlite(test_client, monkeypatch):
    client, workspaces_dir, SessionLocal = test_client
    demo_resp = client.post("/api/projects/demo")
    assert demo_resp.status_code == 201
    project_id = demo_resp.json()["id"]

    ws_calc_before = (workspaces_dir / project_id / "calculator.py").read_text(encoding="utf-8")

    # Simulate structured Groq payload including one valid finding and one hallucinated path
    from app.services.groq_client import GroqCallResult

    fake_payload = GroqAIAnalysisPayload.model_validate(
        {
            "summary": "Found discount formula logic bug and edge case.",
            "findings": [
                {
                    "file_path": "calculator.py",
                    "line_number": 13,
                    "end_line": 13,
                    "issue_type": "Logic Bug",
                    "severity": "High",
                    "title": "Incorrect percentage discount formula",
                    "root_cause": "Subtracts discount_percent directly instead of price * (discount_percent / 100).",
                    "impact": "Returns wrong discounted prices for all items not priced at 100.",
                    "fix_suggestion": "Compute price * (1 - discount_percent / 100.0).",
                    "suggested_patch": "return round(price * (1 - discount_percent / 100.0), 2)",
                    "confidence": "High",
                },
                {
                    "file_path": "nonexistent_hallucinated_file.py",
                    "line_number": 999,
                    "issue_type": "Edge Case",
                    "severity": "Low",
                    "title": "Hallucinated finding",
                    "root_cause": "Should be filtered out.",
                    "impact": "No real impact on code.",
                    "fix_suggestion": "Ignore hallucinated path.",
                    "confidence": "Low",
                },
            ],
        }
    )

    def fail_ai_call(**_kwargs):
        raise AssertionError("Groq must not be invoked without explicit consent")

    monkeypatch.setattr("app.services.ai_analysis_service.call_groq_structured", fail_ai_call)
    for bad_kwargs in (
        {},
        {"json": {}},
        {"json": {"source_sharing_consent": False}},
    ):
        denied = client.post(f"/api/projects/{project_id}/ai-analyze", **bad_kwargs)
        assert denied.status_code == 403
        assert "consent" in denied.json()["detail"].lower()

    monkeypatch.setattr(
        "app.services.ai_analysis_service.call_groq_structured",
        lambda **kwargs: GroqCallResult(
            data=fake_payload,
            model_used="openai/gpt-oss-120b",
            fallback_used=False,
            prompt_tokens=200,
            completion_tokens=120,
            latency_ms=450,
        ),
    )

    resp = client.post(
        f"/api/projects/{project_id}/ai-analyze",
        json={"source_sharing_consent": True},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "completed"
    assert len(data["findings"]) == 1
    assert data["findings"][0]["file_path"] == "calculator.py"
    assert data["findings"][0]["issue_type"] == "Logic Bug"

    # Original file remains untouched
    ws_calc_after = (workspaces_dir / project_id / "calculator.py").read_text(encoding="utf-8")
    assert ws_calc_before == ws_calc_after

    # Verify SQLite persistence and GET endpoint
    get_resp = client.get(f"/api/projects/{project_id}/ai-findings")
    assert get_resp.status_code == 200
    assert len(get_resp.json()["findings"]) == 1

    with SessionLocal() as db:
        assert db.query(AIAnalysis).filter_by(project_id=project_id).count() == 1
        assert db.query(AIFinding).filter_by(project_id=project_id).count() == 1


def test_pytest_generation_validates_ast_and_blocks_traversal(test_client, monkeypatch):
    client, workspaces_dir, SessionLocal = test_client
    demo_resp = client.post("/api/projects/demo")
    assert demo_resp.status_code == 201
    project_id = demo_resp.json()["id"]

    # Reject missing or false source-sharing consent -> 403
    no_consent = client.post(
        f"/api/projects/{project_id}/tests/generate",
        json={"target_file": "calculator.py"},
    )
    assert no_consent.status_code == 403
    no_body = client.post(f"/api/projects/{project_id}/tests/generate")
    assert no_body.status_code == 403

    # Reject path traversal in target_file
    bad_resp = client.post(
        f"/api/projects/{project_id}/tests/generate",
        json={"target_file": "../secrets.py", "source_sharing_consent": True},
    )
    assert bad_resp.status_code == 400

    from app.schemas.schemas import GroqGeneratedTestPayload
    from app.services.groq_client import GroqCallResult

    attempts = {"count": 0}

    def fake_test_gen(**kwargs):
        attempts["count"] += 1
        # First attempt intentionally returns SyntaxError; second attempt repairs it
        if attempts["count"] == 1:
            payload = GroqGeneratedTestPayload.model_validate(
                {
                    "test_file_name": "test_calculator.py",
                    "test_cases": [
                        {
                            "name": "test_discount",
                            "target_function": "calculate_discount",
                            "scenario": "20% off 50",
                            "expected_behavior": "returns 40.0",
                        }
                    ],
                    "test_code": "def test_broken(:\n    assert True\n",
                }
            )
        else:
            payload = GroqGeneratedTestPayload.model_validate(
                {
                    "test_file_name": "test_calculator.py",
                    "test_cases": [
                        {
                            "name": "test_discount",
                            "target_function": "calculate_discount",
                            "scenario": "20% off 50",
                            "expected_behavior": "returns 40.0",
                        }
                    ],
                    "test_code": (
                        "import pytest\n"
                        "from calculator import calculate_discount\n\n"
                        "def test_discount():\n"
                        "    assert calculate_discount(50.0, 20.0) == 40.0\n"
                    ),
                }
            )
        return GroqCallResult(
            data=payload,
            model_used="openai/gpt-oss-120b",
            fallback_used=False,
            prompt_tokens=150,
            completion_tokens=90,
            latency_ms=300,
        )

    monkeypatch.setattr("app.services.test_generation_service.call_groq_structured", fake_test_gen)

    gen_resp = client.post(
        f"/api/projects/{project_id}/tests/generate",
        json={"target_file": "calculator.py", "source_sharing_consent": True},
    )
    assert gen_resp.status_code == 200
    gen_data = gen_resp.json()
    assert gen_data["total_tests"] == 1
    test_item = gen_data["tests"][0]
    assert test_item["test_file_name"] == "test_calculator_ai.py"
    assert test_item["syntax_valid"] is True
    assert test_item["syntax_error"] is None
    ast.parse(test_item["test_code"])

    # Verify generated test is stored in SQLite, NOT written into imported workspace
    assert not (workspaces_dir / project_id / "test_calculator_ai.py").exists()
    with SessionLocal() as db:
        assert db.query(GeneratedTest).filter_by(project_id=project_id).count() == 1


def test_ai_analyze_service_and_route_enforce_consent(test_client, monkeypatch):
    from fastapi import HTTPException
    from app.models.entities import Project
    from app.services import ai_analysis_service

    client, _, SessionLocal = test_client
    demo_resp = client.post("/api/projects/demo")
    assert demo_resp.status_code == 201
    project_id = demo_resp.json()["id"]

    monkeypatch.setattr(
        "app.services.ai_analysis_service.call_groq_structured",
        lambda **_kwargs: (_ for _ in ()).throw(AssertionError("Groq should not be called without consent")),
    )

    assert client.post(f"/api/projects/{project_id}/ai-analyze").status_code == 403
    assert client.post(f"/api/projects/{project_id}/ai-analyze", json={}).status_code == 403
    assert (
        client.post(
            f"/api/projects/{project_id}/ai-analyze",
            json={"source_sharing_consent": False},
        ).status_code
        == 403
    )

    with SessionLocal() as db:
        project = db.get(Project, project_id)
        assert project is not None
        with pytest.raises(HTTPException) as exc_info:
            ai_analysis_service.run_ai_project_analysis(db, project, source_sharing_consent=False)
        assert exc_info.value.status_code == 403
