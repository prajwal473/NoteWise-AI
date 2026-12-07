"""Application settings loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]
ROOT_DIR = BACKEND_DIR.parent


class Settings(BaseSettings):
    """Runtime settings for the NoteWise AI backend."""

    model_config = SettingsConfigDict(
        env_file=(str(ROOT_DIR / ".env"), str(BACKEND_DIR / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "NoteWise AI"
    app_env: str = "development"
    app_version: str = "0.1.0"

    gemini_api_key: str = Field(default="", repr=False)
    gemini_model: str = "gemini-3.5-flash-lite"

    allowed_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    max_upload_mb: int = Field(default=10, ge=1, le=50)
    max_input_chars: int = Field(default=30000, ge=500, le=200000)
    min_input_chars: int = Field(default=120, ge=20, le=2000)
    min_input_words: int = Field(default=20, ge=5, le=500)

    @property
    def max_upload_bytes(self) -> int:
        """Maximum allowed upload size in bytes."""
        return self.max_upload_mb * 1024 * 1024

    @property
    def allowed_origins_list(self) -> list[str]:
        """Parse comma-separated CORS origins."""
        return [origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()]

    @property
    def gemini_configured(self) -> bool:
        """Return True when a non-placeholder Gemini API key is configured."""
        key = self.gemini_api_key.strip()
        return bool(key) and key != "your_gemini_api_key_here"


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
