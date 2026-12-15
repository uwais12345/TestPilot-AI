"""Secure Groq API HTTP client with rate-limit retry, per-model TPM tracking, and JSON validation.

Never logs, prints, or returns GROQ_API_KEY in responses or exceptions.
"""

import json
import random
import re
import threading
import time
from collections import deque
from dataclasses import dataclass
from typing import Generic, Optional, TypeVar

import httpx
from pydantic import BaseModel, ValidationError

from app.config import settings
from app.schemas.schemas import AIStatusResponse
from app.services.exceptions import GroqRateLimitError, GroqServiceError

T = TypeVar("T", bound=BaseModel)

_CODE_FENCE_RE = re.compile(r"^```(?:json)?\s*|\s*```$", re.IGNORECASE)
_TRY_AGAIN_RE = re.compile(
    r"try again in\s+(?:([0-9]+)m)?([0-9]+(?:\.[0-9]+)?)(ms|s)", re.IGNORECASE
)
_DURATION_TOKEN_RE = re.compile(
    r"^(?:([0-9]+)m)?([0-9]+(?:\.[0-9]+)?)(ms|s)?$", re.IGNORECASE
)


@dataclass
class GroqCallResult(Generic[T]):
    """Validated structured response and telemetry from a Groq API call."""

    data: T
    model_used: str
    fallback_used: bool
    prompt_tokens: int
    completion_tokens: int
    latency_ms: int


class ModelRateLimitTracker:
    """Thread-safe per-model sliding 60-second TPM budget and cooldown tracker."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._usage_by_model: dict[str, deque[tuple[float, int]]] = {}
        self._cooldown_until: dict[str, float] = {}

    def reset(self) -> None:
        """Clear all tracked usage and cooldowns (useful in isolated tests)."""
        with self._lock:
            self._usage_by_model.clear()
            self._cooldown_until.clear()

    def _prune_window_locked(self, model: str, now: float) -> deque[tuple[float, int]]:
        window = self._usage_by_model.setdefault(model, deque())
        cutoff = now - 60.0
        while window and window[0][0] <= cutoff:
            window.popleft()
        return window

    def record_usage(self, model: str, total_tokens: int, now: Optional[float] = None) -> None:
        """Record actual token consumption for a specific model."""
        if not model or total_tokens <= 0:
            return
        ts = time.monotonic() if now is None else now
        with self._lock:
            window = self._prune_window_locked(model, ts)
            window.append((ts, int(total_tokens)))

    def mark_rate_limited(
        self, model: str, retry_after_seconds: float, now: Optional[float] = None
    ) -> None:
        """Mark a specific model as cooling down until retry_after_seconds elapses."""
        if not model:
            return
        ts = time.monotonic() if now is None else now
        delay = max(float(retry_after_seconds), 0.1)
        with self._lock:
            existing = self._cooldown_until.get(model, 0.0)
            self._cooldown_until[model] = max(existing, ts + delay)

    def used_tokens_last_minute(self, model: str, now: Optional[float] = None) -> int:
        """Return total tokens consumed by `model` within the last 60 seconds."""
        ts = time.monotonic() if now is None else now
        with self._lock:
            window = self._prune_window_locked(model, ts)
            return sum(tok for _, tok in window)

    def remaining_cooldown(self, model: str, now: Optional[float] = None) -> float:
        """Return remaining rate-limit cooldown seconds for `model`."""
        ts = time.monotonic() if now is None else now
        with self._lock:
            until = self._cooldown_until.get(model, 0.0)
            return max(0.0, until - ts)

    def check_wait_seconds(
        self,
        model: str,
        estimated_tokens: int,
        tpm_limit: Optional[int] = None,
        now: Optional[float] = None,
    ) -> float:
        """Estimate seconds before `model` has enough TPM headroom and cleared cooldown."""
        ts = time.monotonic() if now is None else now
        limit = tpm_limit if tpm_limit is not None else settings.groq_tpm_limit
        with self._lock:
            cooldown_wait = max(0.0, self._cooldown_until.get(model, 0.0) - ts)
            window = self._prune_window_locked(model, ts)
            used = sum(tok for _, tok in window)
            budget_wait = 0.0
            if limit > 0 and window and (used + estimated_tokens) > limit:
                tokens_to_free = (used + estimated_tokens) - limit
                freed = 0
                for entry_ts, entry_tokens in window:
                    freed += entry_tokens
                    if freed >= tokens_to_free:
                        budget_wait = max(0.0, (entry_ts + 60.05) - ts)
                        break
            return max(cooldown_wait, budget_wait)

    def is_rate_limited(
        self,
        model: str,
        estimated_tokens: int,
        tpm_limit: Optional[int] = None,
        now: Optional[float] = None,
    ) -> bool:
        """Return True if `model` is currently in cooldown or would exceed its TPM budget."""
        return (
            self.check_wait_seconds(
                model=model,
                estimated_tokens=estimated_tokens,
                tpm_limit=tpm_limit,
                now=now,
            )
            > 0.0
        )


rate_tracker = ModelRateLimitTracker()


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


def _parse_duration_token(raw: str | None) -> Optional[float]:
    if not raw:
        return None
    text = raw.strip()
    match = _DURATION_TOKEN_RE.match(text)
    if not match:
        return None
    minutes = float(match.group(1) or 0)
    value = float(match.group(2))
    unit = (match.group(3) or "s").lower()
    if unit == "ms":
        return minutes * 60.0 + (value / 1000.0)
    return minutes * 60.0 + value


def _parse_retry_after(headers: httpx.Headers | dict[str, str], err_msg: str) -> Optional[float]:
    lower_headers = {str(k).lower(): str(v) for k, v in headers.items()}

    retry_header = lower_headers.get("retry-after")
    if retry_header:
        parsed = _parse_duration_token(retry_header)
        if parsed is not None:
            return parsed

    reset_tokens = lower_headers.get("x-ratelimit-reset-tokens")
    if reset_tokens:
        parsed = _parse_duration_token(reset_tokens)
        if parsed is not None:
            return parsed

    msg_match = _TRY_AGAIN_RE.search(err_msg or "")
    if msg_match:
        minutes = float(msg_match.group(1) or 0)
        val = float(msg_match.group(2))
        unit = msg_match.group(3).lower()
        seconds = val / 1000.0 if unit == "ms" else val
        return minutes * 60.0 + seconds

    return None


def _compute_backoff_seconds(attempt: int, retry_after_seconds: Optional[float]) -> float:
    """Compute bounded exponential backoff with jitter honoring provider retry timing."""
    base = max(0.5, float(settings.groq_retry_base_seconds))
    max_wait = max(base, float(settings.groq_retry_max_seconds))
    exp_wait = min(base * (2**attempt), max_wait)
    jitter = random.uniform(0.15, 0.75)

    if retry_after_seconds is not None and retry_after_seconds > 0:
        honored = max(retry_after_seconds, exp_wait if retry_after_seconds < 1.0 else retry_after_seconds)
        return min(honored + random.uniform(0.15, 0.65), max_wait)

    return min(exp_wait + jitter, max_wait)


def _estimate_request_tokens(messages: list[dict[str, str]], max_tokens: int) -> int:
    total_chars = sum(len(str(m.get("content") or "")) for m in messages)
    est_prompt = max(1, total_chars // 4)
    est_completion = min(max_tokens, 1200)
    return est_prompt + est_completion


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
    if model.startswith("openai/gpt-oss"):
        payload["reasoning_effort"] = "low"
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

    if resp.status_code == 429:
        err_detail = ""
        try:
            err_json = resp.json()
            err_detail = str(err_json.get("error", {}).get("message") or "")
        except ValueError:
            err_detail = resp.text[:200]
        retry_after = _parse_retry_after(resp.headers, err_detail)
        wait_hint = (
            f" Retry in ~{max(1, round(retry_after))}s."
            if retry_after is not None
            else ""
        )
        raise GroqRateLimitError(
            f"Groq API rate limit reached (HTTP 429) on model {model}.{wait_hint} {err_detail}".strip(),
            retry_after_seconds=retry_after,
            model=model,
        )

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

    # Track low-token warnings from headers proactively if exposed
    try:
        remaining = resp.headers.get("x-ratelimit-remaining-tokens")
        reset_raw = resp.headers.get("x-ratelimit-reset-tokens")
        if remaining is not None and int(float(remaining)) < 250:
            reset_sec = _parse_duration_token(reset_raw)
            if reset_sec and reset_sec > 0:
                rate_tracker.mark_rate_limited(model, min(reset_sec, settings.groq_retry_max_seconds))
    except (ValueError, TypeError):
        pass

    body = resp.json()
    choices = body.get("choices") or []
    if not choices:
        raise GroqServiceError(f"Groq API returned no choices for model {model}.")

    content = str(choices[0].get("message", {}).get("content") or "")
    usage = body.get("usage") or {}
    prompt_tokens = int(usage.get("prompt_tokens") or 0)
    completion_tokens = int(usage.get("completion_tokens") or 0)
    return content, prompt_tokens, completion_tokens


def _is_rate_limit_error(exc: GroqServiceError) -> tuple[bool, Optional[float]]:
    if isinstance(exc, GroqRateLimitError):
        return True, exc.retry_after_seconds
    err_str = str(exc)
    if "HTTP 429" in err_str or "rate limit" in err_str.lower():
        return True, _parse_retry_after({}, err_str)
    return False, None


def _call_with_rate_limit_retry(
    api_key: str,
    model: str,
    messages: list[dict[str, str]],
    temperature: float,
    max_tokens: int,
    use_json_mode: bool = True,
) -> tuple[str, int, int]:
    """Execute a completion with up to 3 bounded Retry-After retries with jitter on HTTP 429."""
    max_retries = max(0, min(int(settings.groq_max_retries), 3))
    est_tokens = _estimate_request_tokens(messages, max_tokens)
    last_rate_err: Optional[GroqRateLimitError] = None

    for attempt in range(max_retries + 1):
        # On initial attempt, respect any active model cooldown or TPM budget from earlier calls
        if attempt == 0:
            wait_needed = rate_tracker.check_wait_seconds(model, est_tokens, settings.groq_tpm_limit)
            if wait_needed > 0:
                if wait_needed <= float(settings.groq_retry_max_seconds) and max_retries > 0:
                    time.sleep(min(wait_needed, float(settings.groq_retry_max_seconds)))
                else:
                    raise GroqRateLimitError(
                        f"Model {model} token budget ({settings.groq_tpm_limit} TPM) is cooling down. Please wait ~{max(1, round(wait_needed))}s before retrying.",
                        retry_after_seconds=wait_needed,
                        model=model,
                    )

        try:
            content, p_tok, c_tok = _single_completion(
                api_key=api_key,
                model=model,
                messages=messages,
                temperature=temperature,
                max_tokens=max_tokens,
                use_json_mode=use_json_mode,
            )
            rate_tracker.record_usage(model, p_tok + c_tok)
            return content, p_tok, c_tok
        except GroqServiceError as exc:
            is_429, retry_hint = _is_rate_limit_error(exc)
            if not is_429:
                raise

            delay = _compute_backoff_seconds(attempt, retry_hint)
            rate_tracker.mark_rate_limited(model, retry_hint or delay)
            last_rate_err = GroqRateLimitError(
                str(exc),
                retry_after_seconds=retry_hint or delay,
                model=model,
            )

            if attempt < max_retries:
                time.sleep(delay)
                continue

            raise GroqRateLimitError(
                f"Groq rate limit reached after {max_retries} retry attempts on {model}. Wait ~{max(1, round(retry_hint or delay))}s before trying again.",
                retry_after_seconds=retry_hint or delay,
                model=model,
            ) from exc

    raise last_rate_err or GroqRateLimitError(
        f"Groq API exhausted {max_retries} rate-limit retries on model {model}.",
        retry_after_seconds=float(settings.groq_retry_base_seconds),
        model=model,
    )


def _call_with_json_mode_fallback(
    *,
    api_key: str,
    model: str,
    messages: list[dict[str, str]],
    temperature: float,
    max_tokens: int,
) -> tuple[str, int, int]:
    """Invoke Groq in JSON mode, falling back to plain completion when Groq rejects JSON schema mode with HTTP 400."""
    try:
        return _call_with_rate_limit_retry(
            api_key=api_key,
            model=model,
            messages=messages,
            temperature=temperature,
            max_tokens=max_tokens,
            use_json_mode=True,
        )
    except GroqServiceError as first_exc:
        if "HTTP 400" in str(first_exc):
            return _call_with_rate_limit_retry(
                api_key=api_key,
                model=model,
                messages=messages,
                temperature=temperature,
                max_tokens=max_tokens,
                use_json_mode=False,
            )
        raise


def call_groq_structured(
    system_prompt: str,
    user_prompt: str,
    response_model: type[T],
    temperature: float = 0.1,
    max_tokens: int = 3500,
) -> GroqCallResult[T]:
    """Call Groq chat completions in JSON mode, validate with Pydantic, and fallback safely."""
    api_key = _require_api_key()
    models_to_try = [settings.groq_model]
    if settings.groq_fallback_model and settings.groq_fallback_model != settings.groq_model:
        models_to_try.append(settings.groq_fallback_model)

    started = time.perf_counter()
    last_error: Optional[Exception] = None
    total_prompt_tokens = 0
    total_completion_tokens = 0

    for idx, model_name in enumerate(models_to_try):
        fallback_used = idx > 0
        messages: list[dict[str, str]] = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ]
        est_tokens = _estimate_request_tokens(messages, max_tokens)

        # Avoid immediate fallback if the fallback model itself is currently rate-limited
        if fallback_used and isinstance(last_error, GroqRateLimitError):
            fallback_wait = rate_tracker.check_wait_seconds(
                model_name, est_tokens, settings.groq_tpm_limit
            )
            if fallback_wait > 0:
                primary_wait = last_error.retry_after_seconds or fallback_wait
                best_wait = max(1, round(min(primary_wait, fallback_wait)))
                raise GroqRateLimitError(
                    f"Groq rate limit active on both {models_to_try[0]} and fallback {model_name} "
                    f"({settings.groq_tpm_limit} TPM). Please wait ~{best_wait}s and retry.",
                    retry_after_seconds=float(best_wait),
                    model=model_name,
                ) from last_error

        try:
            raw_content, p_tok, c_tok = _call_with_json_mode_fallback(
                api_key=api_key,
                model=model_name,
                messages=messages,
                temperature=temperature,
                max_tokens=max_tokens,
            )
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
                # One structured repair attempt on the same model, with rate-limit retry and HTTP 400 JSON-mode fallback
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
                repaired_raw, rp_tok, rc_tok = _call_with_json_mode_fallback(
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
        except GroqRateLimitError as rate_exc:
            last_error = rate_exc
            continue
        except (GroqServiceError, json.JSONDecodeError, ValidationError) as exc:
            last_error = exc
            # Do not retry authentication errors on fallback model
            if "401" in str(exc):
                raise GroqServiceError(str(exc)) from exc
            continue

    if isinstance(last_error, GroqRateLimitError):
        raise last_error
    raise GroqServiceError(f"Groq structured completion failed across models: {last_error}")
