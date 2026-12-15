"""Secure Groq API HTTP client with structured JSON validation and model fallback.

Never logs, prints, or returns GROQ_API_KEY in responses or exceptions.
"""

import json
import re
import time
from dataclasses import dataclass
from typing import Generic, TypeVar

import httpx
from pydantic import BaseModel, ValidationError

from app.config import settings
from app.schemas.schemas import AIStatusResponse
from app.services.exceptions import GroqServiceError

T = TypeVar("T", bound=BaseModel)

_CODE_FENCE_RE = re.compile(r"^```(?:json)?\s*|\s*```$", re.IGNORECASE)


@dataclass
class GroqCallResult(Generic[T]):
    """Validated structured response and telemetry from a Groq API call."""

    data: T
    model_used: str
    fallback_used: bool
    prompt_tokens: int
    completion_tokens: int
    latency_ms: int


def _extract_json_object(raw_text: str) -> str:
    cleaned = (raw_text or "").strip()
    if cleaned.startswith("```"):
        cleaned = _CODE_FENCE_RE.sub("", cleaned).strip()
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end != -1 and end > start:
        return cleaned[start : end + 1]
    return cleaned


def _require_api_key() -> str:
    api_key = settings.groq_api_key.get_secret_value().strip()
    if not api_key:
        raise GroqServiceError(
            "GROQ_API_KEY is not configured. Set GROQ_API_KEY in backend/.env to run Phase 2 AI features."
        )
    return api_key


def check_groq_health() -> AIStatusResponse:
    """Verify Groq API key presence and live model availability without exposing credentials."""
    configured = settings.has_groq_api_key
    if not configured:
        return AIStatusResponse(
            configured=False,
            connected=False,
            primary_model=settings.groq_model,
            fallback_model=settings.groq_fallback_model,
            available_models=[],
            error="GROQ_API_KEY is not configured in backend/.env.",
        )

    api_key = settings.groq_api_key.get_secret_value().strip()
    url = f"{settings.groq_api_base.rstrip('/')}/models"
    try:
        with httpx.Client(timeout=15.0) as client:
            resp = client.get(url, headers={"Authorization": f"Bearer {api_key}"})
        if resp.status_code != 200:
            return AIStatusResponse(
                configured=True,
                connected=False,
                primary_model=settings.groq_model,
                fallback_model=settings.groq_fallback_model,
                available_models=[],
                error=f"Groq models endpoint returned HTTP {resp.status_code}.",
            )
        models = sorted(
            str(m.get("id"))
            for m in (resp.json().get("data") or [])
            if isinstance(m, dict) and m.get("id")
        )
        return AIStatusResponse(
            configured=True,
            connected=True,
            primary_model=settings.groq_model,
            fallback_model=settings.groq_fallback_model,
            available_models=models,
            error=None,
        )
    except httpx.HTTPError as exc:
        return AIStatusResponse(
            configured=True,
            connected=False,
            primary_model=settings.groq_model,
            fallback_model=settings.groq_fallback_model,
            available_models=[],
            error=f"Groq network connectivity check failed: {type(exc).__name__}",
        )


def _single_completion(
    api_key: str,
    model: str,
    messages: list[dict[str, str]],
    temperature: float,
    max_tokens: int,
    use_json_mode: bool = True,
) -> tuple[str, int, int]:
    url = f"{settings.groq_api_base.rstrip('/')}/chat/completions"
    payload: dict = {
        "model": model,
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max_tokens,
    }
    if use_json_mode:
        payload["response_format"] = {"type": "json_object"}
    try:
        with httpx.Client(timeout=float(settings.groq_timeout_seconds)) as client:
            resp = client.post(
                url,
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json=payload,
            )
    except httpx.TimeoutException as exc:
        raise GroqServiceError(
            f"Groq API request timed out after {settings.groq_timeout_seconds}s using model {model}."
        ) from exc
    except httpx.HTTPError as exc:
        raise GroqServiceError(
            f"Groq API HTTP transport error ({type(exc).__name__}) using model {model}."
        ) from exc

    if resp.status_code == 401:
        raise GroqServiceError("Groq API authentication failed (HTTP 401). Check GROQ_API_KEY.")
    if resp.status_code != 200:
        err_detail = ""
        try:
            err_json = resp.json()
            err_detail = str(err_json.get("error", {}).get("message") or "")
        except ValueError:
            err_detail = resp.text[:200]
        raise GroqServiceError(
            f"Groq API returned HTTP {resp.status_code} for model {model}: {err_detail}"
        )

    body = resp.json()
    choices = body.get("choices") or []
    if not choices:
        raise GroqServiceError(f"Groq API returned no choices for model {model}.")

    content = str(choices[0].get("message", {}).get("content") or "")
    usage = body.get("usage") or {}
    prompt_tokens = int(usage.get("prompt_tokens") or 0)
    completion_tokens = int(usage.get("completion_tokens") or 0)
    return content, prompt_tokens, completion_tokens


def _extract_retry_seconds(err_msg: str) -> float:
    match = re.search(r"try again in\s+([0-9]+(?:\.[0-9]+)?)s", err_msg, re.IGNORECASE)
    if match:
        return min(float(match.group(1)) + 1.5, 25.0)
    return 4.0


def _call_with_rate_limit_retry(
    api_key: str,
    model: str,
    messages: list[dict[str, str]],
    temperature: float,
    max_tokens: int,
    use_json_mode: bool,
) -> tuple[str, int, int]:
    """Execute a single completion with bounded Retry-After backoff on HTTP 429."""
    for attempt in range(3):
        try:
            return _single_completion(
                api_key=api_key,
                model=model,
                messages=messages,
                temperature=temperature,
                max_tokens=max_tokens,
                use_json_mode=use_json_mode,
            )
        except GroqServiceError as exc:
            err_str = str(exc)
            if "HTTP 429" in err_str and attempt < 2:
                time.sleep(_extract_retry_seconds(err_str))
                continue
            raise
    raise GroqServiceError(f"Groq API exhausted rate-limit retries on model {model}.")


def call_groq_structured(
    system_prompt: str,
    user_prompt: str,
    response_model: type[T],
    temperature: float = 0.1,
    max_tokens: int = 3500,
) -> GroqCallResult[T]:
    """Call Groq chat completions in JSON mode, validate with Pydantic, and fallback if needed."""
    api_key = _require_api_key()
    models_to_try = [settings.groq_model]
    if settings.groq_fallback_model and settings.groq_fallback_model != settings.groq_model:
        models_to_try.append(settings.groq_fallback_model)

    started = time.perf_counter()
    last_error: Exception | None = None
    total_prompt_tokens = 0
    total_completion_tokens = 0

    for idx, model_name in enumerate(models_to_try):
        fallback_used = idx > 0
        messages: list[dict[str, str]] = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ]
        try:
            try:
                raw_content, p_tok, c_tok = _call_with_rate_limit_retry(
                    api_key=api_key,
                    model=model_name,
                    messages=messages,
                    temperature=temperature,
                    max_tokens=max_tokens,
                    use_json_mode=True,
                )
            except GroqServiceError as first_exc:
                err_str = str(first_exc)
                if "HTTP 400" in err_str:
                    raw_content, p_tok, c_tok = _call_with_rate_limit_retry(
                        api_key=api_key,
                        model=model_name,
                        messages=messages,
                        temperature=temperature,
                        max_tokens=max_tokens,
                        use_json_mode=False,
                    )
                else:
                    raise
            total_prompt_tokens += p_tok
            total_completion_tokens += c_tok

            try:
                parsed = json.loads(_extract_json_object(raw_content))
                validated = response_model.model_validate(parsed)
                elapsed_ms = int((time.perf_counter() - started) * 1000)
                return GroqCallResult(
                    data=validated,
                    model_used=model_name,
                    fallback_used=fallback_used,
                    prompt_tokens=total_prompt_tokens,
                    completion_tokens=total_completion_tokens,
                    latency_ms=elapsed_ms,
                )
            except (json.JSONDecodeError, ValidationError) as parse_exc:
                # One structured repair attempt on the same model
                repair_messages = messages + [
                    {"role": "assistant", "content": raw_content},
                    {
                        "role": "user",
                        "content": (
                            "Your previous JSON response failed strict schema validation with error:\n"
                            f"{parse_exc}\n\n"
                            "Return ONLY a valid JSON object strictly conforming to the requested schema."
                        ),
                    },
                ]
                repaired_raw, rp_tok, rc_tok = _single_completion(
                    api_key=api_key,
                    model=model_name,
                    messages=repair_messages,
                    temperature=0.0,
                    max_tokens=max_tokens,
                )
                total_prompt_tokens += rp_tok
                total_completion_tokens += rc_tok
                repaired_parsed = json.loads(_extract_json_object(repaired_raw))
                validated = response_model.model_validate(repaired_parsed)
                elapsed_ms = int((time.perf_counter() - started) * 1000)
                return GroqCallResult(
                    data=validated,
                    model_used=model_name,
                    fallback_used=fallback_used,
                    prompt_tokens=total_prompt_tokens,
                    completion_tokens=total_completion_tokens,
                    latency_ms=elapsed_ms,
                )
        except (GroqServiceError, json.JSONDecodeError, ValidationError) as exc:
            last_error = exc
            # Do not retry authentication errors on fallback model
            if "HTTP 401" in str(exc):
                raise GroqServiceError(str(exc)) from exc
            if "HTTP 429" in str(exc) or "HTTP 413" in str(exc):
                time.sleep(_extract_retry_seconds(str(exc)))
            continue

    raise GroqServiceError(f"Groq structured completion failed across models: {last_error}")
