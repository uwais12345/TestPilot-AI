"""Domain exceptions for TestPilot AI services."""

from typing import Optional


class ScannerExecutionError(RuntimeError):
    """Raised when an external static or security analyzer fails or times out."""


class GroqServiceError(RuntimeError):
    """Raised when Groq API communication or structured JSON validation fails."""


class GroqRateLimitError(GroqServiceError):
    """Raised when Groq API rate limits persist after bounded retries."""

    def __init__(
        self,
        message: str,
        *,
        retry_after_seconds: Optional[float] = None,
        model: Optional[str] = None,
    ) -> None:
        super().__init__(message)
        self.retry_after_seconds = retry_after_seconds
        self.model = model
