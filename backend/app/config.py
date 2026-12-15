"""Application configuration loaded securely from environment variables."""

from pathlib import Path
from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BASE_DIR.parent


class Settings(BaseSettings):
    """Central configuration for TestPilot AI Phases 1, 2 & 3."""

    app_name: str = "TestPilot AI"
    app_env: str = "development"
    backend_host: str = "127.0.0.1"
    backend_port: int = 8000

    database_url: str = f"sqlite:///{(BASE_DIR / 'data' / 'testpilot.db').as_posix()}"
    workspaces_dir: str = str(BASE_DIR / "workspaces")
    demo_project_dir: str = str(PROJECT_ROOT / "demo_project")

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    max_upload_size_mb: int = 10
    max_extracted_size_mb: int = 25
    max_archive_files: int = 500
    max_compression_ratio: int = 100
    clone_timeout_seconds: int = 30
    analyzer_timeout_seconds: int = 30

    # Phase 2 Groq API configuration (SecretStr prevents accidental logging/printing)
    groq_api_key: SecretStr = SecretStr("")
    groq_model: str = "openai/gpt-oss-120b"
    groq_fallback_model: str = "openai/gpt-oss-20b"
    groq_timeout_seconds: int = 60
    groq_api_base: str = "https://api.groq.com/openai/v1"
    groq_tpm_limit: int = 8000
    groq_max_retries: int = 3
    groq_retry_base_seconds: float = 2.0
    groq_retry_max_seconds: float = 25.0
    max_ai_files_per_run: int = 12

    # Phase 3 Docker runner & self-learning configuration
    docker_runner_image: str = "testpilot-runner:py312"
    docker_memory_limit: str = "512m"
    docker_cpu_limit: str = "1"
    docker_pids_limit: int = 64
    docker_timeout_seconds: int = 60
    docker_tmpfs_size: str = "64m"
    max_artifact_bytes: int = 5 * 1024 * 1024
    learning_similarity_threshold: float = 0.12
    learning_top_k: int = 3

    model_config = SettingsConfigDict(
        env_file=(str(PROJECT_ROOT / ".env"), str(BASE_DIR / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def has_groq_api_key(self) -> bool:
        return bool(self.groq_api_key.get_secret_value().strip())

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def workspaces_path(self) -> Path:
        path = Path(self.workspaces_dir)
        if not path.is_absolute():
            path = (BASE_DIR / path).resolve()
        return path

    @property
    def demo_project_path(self) -> Path:
        path = Path(self.demo_project_dir)
        if not path.is_absolute():
            path = (PROJECT_ROOT / path).resolve()
        return path

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_size_mb * 1024 * 1024

    @property
    def max_extracted_bytes(self) -> int:
        return self.max_extracted_size_mb * 1024 * 1024


settings = Settings()
