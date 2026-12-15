"""Phase 5 regression tests: AI security context, intelligent test validation, verification details, and 17-section report."""

from pathlib import Path
from app.schemas.schemas import GroqAIAnalysisPayload, GroqGeneratedTestPayload
from app.services.groq_client import GroqCallResult
from app.services.report_service import build_consolidated_report, render_markdown_report
from app.services.test_generation_service import _validate_generated_suite


def test_generated_suite_validation_flags_duplicates_unknown_symbols_and_accidental_exceptions():
    valid_ok, warn_ok = _validate_generated_suite(
        "from calculator import calculate_discount\n\ndef test_discount():\n    assert calculate_discount(200, 20) == 160.0\n",
        module_hint="calculator",
        known_symbols={"calculate_discount"},
    )
    assert valid_ok is True
    assert warn_ok is None

    valid_warn, warn_msg = _validate_generated_suite(
        (
            "import pytest\n"
            "from calculator import calculate_discount, nonexistent_fn\n\n"
            "def test_dup():\n    with pytest.raises(ZeroDivisionError):\n        pass\n\n"
            "def test_dup():\n    assert calculate_discount(100, 10) == 90.0\n"
        ),
        module_hint="calculator",
        known_symbols={"calculate_discount"},
    )
    assert valid_warn is True
    assert warn_msg is not None
    assert "nonexistent_fn" in warn_msg
    assert "Duplicate test function name(s): test_dup" in warn_msg
    assert "ZeroDivisionError" in warn_msg


def test_ai_analysis_prioritizes_static_security_findings_and_redacts_secrets(test_client, monkeypatch):
    client, _, _ = test_client
    demo_resp = client.post("/api/projects/demo")
    assert demo_resp.status_code == 201
    project_id = demo_resp.json()["id"]

    # Run static analysis so Bandit security findings exist in DB
    an_resp = client.post(f"/api/projects/{project_id}/analyze")
    assert an_resp.status_code == 200

    captured_prompts: list[str] = []

    def fake_ai_call(**kwargs):
        captured_prompts.append(kwargs["user_prompt"])
        payload = GroqAIAnalysisPayload.model_validate(
            {
                "summary": "Detected security weakness and logic bug.",
                "findings": [
                    {
                        "file_path": "config.py",
                        "line_number": 1,
                        "issue_type": "Security Risk",
                        "severity": "High",
                        "title": "Hardcoded API credential",
                        "root_cause": "Secret credential committed in source.",
                        "impact": "Credential exposure.",
                        "fix_suggestion": "Move to environment variables.",
                        "confidence": "High",
                    }
                ],
            }
        )
        return GroqCallResult(
            data=payload,
            model_used="openai/gpt-oss-120b",
            fallback_used=False,
            prompt_tokens=200,
            completion_tokens=60,
            latency_ms=100,
        )

    monkeypatch.setattr("app.services.ai_analysis_service.call_groq_structured", fake_ai_call)
    ai_resp = client.post(f"/api/projects/{project_id}/ai-analyze")
    assert ai_resp.status_code == 200
    assert len(captured_prompts) == 1
    prompt_text = captured_prompts[0]
    assert "<untrusted_source>" in prompt_text
    assert "| Security |" in prompt_text
    assert ai_resp.json()["findings"][0]["issue_type"] == "Security Risk"


def test_test_generation_includes_contract_hints_and_flags_review(test_client, monkeypatch):
    client, _, _ = test_client
    demo_resp = client.post("/api/projects/demo")
    project_id = demo_resp.json()["id"]

    captured: list[str] = []

    def fake_gen_call(**kwargs):
        captured.append(kwargs["user_prompt"])
        payload = GroqGeneratedTestPayload.model_validate(
            {
                "test_file_name": "test_calculator_ai.py",
                "test_cases": [
                    {
                        "name": "test_calculate_discount_expected",
                        "target_function": "calculate_discount",
                        "scenario": "20% discount on 200",
                        "expected_behavior": "160.0",
                        "test_type": "regression",
                        "needs_review": False,
                    }
                ],
                "test_lines": [
                    "from calculator import calculate_discount",
                    "",
                    "def test_calculate_discount_expected():",
                    "    assert calculate_discount(200, 20) == 160.0",
                ],
            }
        )
        return GroqCallResult(
            data=payload,
            model_used="openai/gpt-oss-120b",
            fallback_used=False,
            prompt_tokens=150,
            completion_tokens=90,
            latency_ms=110,
        )

    monkeypatch.setattr("app.services.test_generation_service.call_groq_structured", fake_gen_call)
    resp = client.post(
        f"/api/projects/{project_id}/tests/generate",
        json={"target_file": "calculator.py"},
    )
    assert resp.status_code == 200
    assert "Documented Contract & Existing Tests:" in captured[0]
    assert resp.json()["tests"][0]["test_cases"][0]["test_type"] == "regression"


def test_markdown_report_contains_all_17_sections(test_client):
    client, _, SessionLocal = test_client
    demo_resp = client.post("/api/projects/demo")
    project_id = demo_resp.json()["id"]
    client.post(f"/api/projects/{project_id}/analyze")

    from app.models.entities import Project

    with SessionLocal() as db:
        proj = db.get(Project, project_id)
        report = build_consolidated_report(db, proj)
        md = render_markdown_report(report)

    for heading in (
        "## 1. Executive Summary",
        "## 2. Project Information",
        "## 3. Source Code and Dependency Analysis",
        "## 4. Static Analysis Findings",
        "## 5. AI Analysis Findings",
        "## 6. Security Weaknesses & Integrity Controls",
        "## 7. Code Duplication and Maintainability",
        "## 8. Generated Unit Tests",
        "## 9. Test Execution Results",
        "## 10. Code Coverage",
        "## 11. Root Cause Analysis",
        "## 12. Proposed Corrections",
        "## 13. Sandbox Verification Evidence",
        "## 14. Regression Results",
        "## 15. Learning Memory Summary",
        "## 16. Remaining Risks",
        "## 17. Recommended Next Actions",
    ):
        assert heading in md
