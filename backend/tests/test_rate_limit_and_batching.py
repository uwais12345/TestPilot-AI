"""Tests for Groq HTTP 429 retry, per-model TPM tracking, batching, and error preservation."""

import json
import pytest
from pydantic import SecretStr

from app.config import settings
from app.models.entities import AIAnalysis, TestResult, TestRun
from app.schemas.schemas import GroqAIAnalysisPayload, GroqDebugPayload
from app.services.debugging_service import redact_secrets
from app.services.exceptions import GroqRateLimitError, GroqServiceError
from app.services.groq_client import GroqCallResult, call_groq_structured, rate_tracker


@pytest.fixture(autouse=True)
def _reset_rate_tracker():
    rate_tracker.reset()
    yield
    rate_tracker.reset()


def test_http_429_retry_after_header_and_recovery(monkeypatch):
    monkeypatch.setattr(settings, "groq_api_key", SecretStr("gsk_unit_test_dummy"))
    monkeypatch.setattr(settings, "groq_model", "primary-model")
    monkeypatch.setattr(settings, "groq_fallback_model", "fallback-model")
    monkeypatch.setattr(settings, "groq_max_retries", 3)
    monkeypatch.setattr(settings, "groq_retry_base_seconds", 0.5)
    monkeypatch.setattr(settings, "groq_retry_max_seconds", 5.0)

    sleeps: list[float] = []
    monkeypatch.setattr("app.services.groq_client.time.sleep", lambda s: sleeps.append(s))

    attempts = {"count": 0}

    class _MockResponse:
        def __init__(self, status_code, body, headers=None):
            self.status_code = status_code
            self._body = body
            self.headers = headers or {}
            self.text = json.dumps(body)

        def json(self):
            return self._body

    class _FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, headers=None, json=None):
            attempts["count"] += 1
            if attempts["count"] == 1:
                return _MockResponse(
                    429,
                    {"error": {"message": "Rate limit exceeded"}},
                    headers={"Retry-After": "1.2"},
                )
            if attempts["count"] == 2:
                return _MockResponse(
                    429,
                    {"error": {"message": "Please try again in 0.8s."}},
                    headers={},
                )
            return _MockResponse(
                200,
                {
                    "choices": [
                        {
                            "message": {
                                "content": '{"summary": "Recovered after backoff.", "findings": []}'
                            }
                        }
                    ],
                    "usage": {"prompt_tokens": 120, "completion_tokens": 30},
                },
            )

    monkeypatch.setattr("app.services.groq_client.httpx.Client", _FakeClient)

    res = call_groq_structured("sys", "usr", GroqAIAnalysisPayload)
    assert attempts["count"] == 3
    assert len(sleeps) >= 2
    assert sleeps[0] >= 1.2
    assert res.model_used == "primary-model"
    assert res.fallback_used is False
    assert res.data.summary == "Recovered after backoff."
    assert rate_tracker.used_tokens_last_minute("primary-model") == 150
    assert rate_tracker.used_tokens_last_minute("fallback-model") == 0


def test_rate_limit_exhaustion_max_3_retries_and_skips_rate_limited_fallback(monkeypatch):
    monkeypatch.setattr(settings, "groq_api_key", SecretStr("gsk_unit_test_dummy"))
    monkeypatch.setattr(settings, "groq_model", "openai/gpt-oss-120b")
    monkeypatch.setattr(settings, "groq_fallback_model", "openai/gpt-oss-20b")
    monkeypatch.setattr(settings, "groq_tpm_limit", 8000)
    monkeypatch.setattr(settings, "groq_max_retries", 3)
    monkeypatch.setattr(settings, "groq_retry_base_seconds", 0.5)
    monkeypatch.setattr(settings, "groq_retry_max_seconds", 4.0)

    sleeps: list[float] = []
    monkeypatch.setattr("app.services.groq_client.time.sleep", lambda s: sleeps.append(s))

    # Separate per-model TPM budget: primary nearly full, fallback initially clear
    rate_tracker.record_usage("openai/gpt-oss-120b", 7600)
    assert rate_tracker.is_rate_limited("openai/gpt-oss-120b", 1000, tpm_limit=8000) is True
    assert rate_tracker.is_rate_limited("openai/gpt-oss-20b", 1000, tpm_limit=8000) is False

    # Now mark fallback model as rate-limited too; primary also exhausts 3 retries (4 total calls)
    rate_tracker.reset()
    rate_tracker.mark_rate_limited("openai/gpt-oss-20b", 12.0)

    called_models: list[str] = []

    def always_429(api_key, model, messages, temperature, max_tokens, use_json_mode=True):
        called_models.append(model)
        raise GroqRateLimitError(
            "HTTP 429 rate limit exceeded. try again in 2.0s",
            retry_after_seconds=2.0,
            model=model,
        )

    monkeypatch.setattr("app.services.groq_client._single_completion", always_429)

    with pytest.raises(GroqRateLimitError) as exc_info:
        call_groq_structured("sys", "usr", GroqAIAnalysisPayload)

    # 1 initial + 3 retries = 4 calls on primary; 0 immediate calls to rate-limited fallback
    assert called_models == ["openai/gpt-oss-120b"] * 4
    assert len(sleeps) == 3
    assert exc_info.value.retry_after_seconds is not None


def test_debugging_batches_failures_and_preserves_prior_records_on_429(test_client, monkeypatch):
    client, _, SessionLocal = test_client
    demo_resp = client.post("/api/projects/demo")
    assert demo_resp.status_code == 201
    project_id = demo_resp.json()["id"]

    with SessionLocal() as db:
        db.add(
            AIAnalysis(
                id="prior-ai-run",
                project_id=project_id,
                model_used="openai/gpt-oss-120b",
                status="completed",
                summary_text="Prior AI analysis must remain preserved.",
            )
        )
        run = TestRun(
            id="batch-run-1",
            project_id=project_id,
            status="failed",
            runner_type="docker",
            selected_test_ids_json="[]",
            include_existing_tests=True,
            total_tests=4,
            passed=0,
            failed=4,
            skipped=0,
            errors=0,
            coverage_percentage=45.0,
        )
        db.add(run)
        for idx, (tname, msg, tb) in enumerate(
            [
                (
                    "test_calculate_discount",
                    "assert 90.0 == 80.0",
                    "calculator.py:13: AssertionError",
                ),
                (
                    "test_apply_coupon",
                    "assert 95.0 == 85.0",
                    "calculator.py:18: AssertionError",
                ),
                (
                    "test_order_total",
                    "ZeroDivisionError: division by zero",
                    "orders.py:24: ZeroDivisionError",
                ),
                (
                    "test_validate_qty",
                    "ValueError not raised",
                    "validation.py:11: AssertionError",
                ),
            ]
        ):
            db.add(
                TestResult(
                    id=f"fail-{idx}",
                    test_run_id="batch-run-1",
                    test_name=tname,
                    file_path="tests/test_calculator.py",
                    status="failed",
                    duration_ms=4,
                    failure_message=msg,
                    traceback=tb,
                )
            )
        db.commit()

    seen_prompts: list[str] = []
    seen_max_tokens: list[int] = []

    def fake_debug_call(**kwargs):
        seen_prompts.append(kwargs["user_prompt"])
        seen_max_tokens.append(kwargs["max_tokens"])
        payload = GroqDebugPayload.model_validate(
            {
                "summary": f"Batch {len(seen_prompts)} analyzed.",
                "proposals": [
                    {
                        "test_name": "test_calculate_discount",
                        "target_file": "calculator.py",
                        "root_cause": "Subtracts flat percentage.",
                        "assumptions": ["discount is percentage"],
                        "correction_strategy": "Use percentage calculation.",
                        "original_lines": ["    return round(price - discount_percent, 2)"],
                        "replacement_lines": ["    return round(price * (1 - discount_percent / 100.0), 2)"],
                    }
                ],
            }
        )
        return GroqCallResult(
            data=payload,
            model_used="openai/gpt-oss-120b",
            fallback_used=False,
            prompt_tokens=400,
            completion_tokens=200,
            latency_ms=100,
        )

    monkeypatch.setattr("app.services.debugging_service.call_groq_structured", fake_debug_call)

    ok_resp = client.post(
        "/api/test-runs/batch-run-1/debug",
        json={"source_sharing_consent": True},
    )
    assert ok_resp.status_code == 200
    # 4 distinct failures -> 2 compact batches of size 2
    assert len(seen_prompts) == 2
    assert all(len(p) < 4500 for p in seen_prompts)
    assert all(mt <= 1100 for mt in seen_max_tokens)

    # Simulate rate limit exhaustion -> returns HTTP 429 with Retry-After and preserves prior records
    def raise_429(**kwargs):
        raise GroqRateLimitError(
            "Groq rate limit reached after 3 retries.",
            retry_after_seconds=9.0,
            model="openai/gpt-oss-120b",
        )

    monkeypatch.setattr("app.services.debugging_service.call_groq_structured", raise_429)

    rl_resp = client.post(
        "/api/test-runs/batch-run-1/debug",
        json={"source_sharing_consent": True},
    )
    assert rl_resp.status_code == 429
    assert rl_resp.headers.get("retry-after") == "9"
    assert "preserved" in rl_resp.json()["detail"].lower()

    # Verify prior persisted debug analysis and AI analysis still exist intact
    prev_dbg = client.get("/api/test-runs/batch-run-1/debug")
    assert prev_dbg.status_code == 200
    assert prev_dbg.json()["proposals"][0]["target_file"] == "calculator.py"

    prev_ai = client.get(f"/api/projects/{project_id}/ai-findings")
    assert prev_ai.status_code == 200
    assert prev_ai.json()["status"] == "completed"
    assert prev_ai.json()["summary_text"] == "Prior AI analysis must remain preserved."


def test_repair_call_falls_back_on_http_400_json_mode(monkeypatch):
    monkeypatch.setattr(settings, "groq_api_key", SecretStr("gsk_unit_test_dummy"))
    monkeypatch.setattr(settings, "groq_model", "primary-model")
    monkeypatch.setattr(settings, "groq_fallback_model", "")

    calls: list[bool] = []

    def fake_single_call(*, api_key, model, messages, temperature, max_tokens, use_json_mode):
        calls.append(use_json_mode)
        if len(calls) == 1:
            # Initial call fails JSON validation mode with HTTP 400
            raise GroqServiceError("Groq API returned HTTP 400: json_validate_failed")
        if len(calls) == 2:
            # Plain completion fallback returns invalid JSON so repair runs
            return ('not valid json {', 20, 10)
        if len(calls) == 3:
            # Repair call with use_json_mode=True also hits HTTP 400 -> must fall back cleanly
            raise GroqServiceError("Groq API returned HTTP 400: json_validate_failed")
        return ('{"summary": "Valid fallback summary", "findings": []}', 25, 15)

    monkeypatch.setattr("app.services.groq_client._single_completion", fake_single_call)

    res = call_groq_structured(
        system_prompt="Return JSON",
        user_prompt="Analyze code",
        response_model=GroqAIAnalysisPayload,
    )
    assert res.data.summary == "Valid fallback summary"
    assert calls == [True, False, True, False]


def test_upload_stream_rejects_oversized_zip_before_buffering(test_client, monkeypatch):
    client, _, _ = test_client
    monkeypatch.setattr(settings, "max_upload_size_mb", 1)
    oversized = b"PK" + (b"\x00" * (1 * 1024 * 1024 + 4096))
    resp = client.post(
        "/api/projects/upload",
        files={"file": ("too_big.zip", oversized, "application/zip")},
    )
    assert resp.status_code == 413
    assert "limit" in resp.json()["detail"].lower()


def test_redact_secrets_covers_tokens_aws_and_bearer():
    sample = (
        'GROQ="gsk_abcdef1234567890"\n'
        'GH="ghp_ExampleFakeToken1234567890abcdef"\n'
        'PAT="github_pat_11AAAAA0123456789abcdef_xyz"\n'
        'AWS="AKIAIOSFODNN7EXAMPLE"\n'
        'AUTH="Bearer eyJhbGciOiJIUzI1NiJ9.payload"\n'
        "password = 'supersecretpassword'\n"
    )
    redacted = redact_secrets(sample)
    assert "gsk_abcdef" not in redacted
    assert "ghp_ExampleFake" not in redacted
    assert "github_pat_11" not in redacted
    assert "AKIAIOSFODNN7EXAMPLE" not in redacted
    assert "eyJhbGciOiJIUzI1NiJ9" not in redacted
    assert "supersecretpassword" not in redacted
    assert "[REDACTED_GROQ_KEY]" in redacted
    assert "[REDACTED_GITHUB_TOKEN]" in redacted
    assert "[REDACTED_AWS_KEY]" in redacted
    assert "Bearer [REDACTED_TOKEN]" in redacted
