"""Domain exceptions for TestPilot AI services."""


class ScannerExecutionError(RuntimeError):
    """Raised when an external static or security analyzer fails or times out."""


class GroqServiceError(RuntimeError):
    """Raised when Groq API communication or structured JSON validation fails."""
