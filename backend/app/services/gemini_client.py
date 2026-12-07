"""Google Gemini API client wrapper using the official google-genai SDK."""

from typing import Any, Protocol
from fastapi import Depends
from google import genai
from google.genai import errors as genai_errors
from google.genai import types
from pydantic import BaseModel

from app.core.config import Settings, get_settings
from app.core.errors import (
    AIAuthenticationError,
    AIConfigurationError,
    AIInvalidResponseError,
    AIRateLimitError,
    AIServiceError,
)


class AIModelClient(Protocol):
    """Protocol enabling clean dependency injection for Gemini and test doubles."""

    def generate(
        self,
        *,
        prompt: str,
        system_instruction: str | None = None,
        temperature: float = 0.2,
        response_schema: type[BaseModel] | None = None,
    ) -> str:
        """Generate text or structured JSON from a prompt."""


class GeminiClient:
    """Thin, error-resilient wrapper around the official google-genai Client."""

    def __init__(self, settings: Settings, sdk_client: Any | None = None) -> None:
        self._settings = settings
        self._sdk_client = sdk_client

    def _get_client(self) -> Any:
        if not self._settings.gemini_configured:
            raise AIConfigurationError(
                "GEMINI_API_KEY is missing or still set to the placeholder value. "
                "Set a valid key in backend/.env."
            )
        if self._sdk_client is None:
            self._sdk_client = genai.Client(api_key=self._settings.gemini_api_key.strip())
        return self._sdk_client

    def generate(
        self,
        *,
        prompt: str,
        system_instruction: str | None = None,
        temperature: float = 0.2,
        response_schema: type[BaseModel] | None = None,
    ) -> str:
        """Call Gemini generate_content and map SDK errors to structured NoteWise errors."""
        client = self._get_client()

        config_kwargs: dict[str, Any] = {"temperature": temperature}
        if system_instruction:
            config_kwargs["system_instruction"] = system_instruction
        if response_schema is not None:
            config_kwargs["response_mime_type"] = "application/json"
            config_kwargs["response_schema"] = response_schema

        config = types.GenerateContentConfig(**config_kwargs)

        try:
            response = client.models.generate_content(
                model=self._settings.gemini_model,
                contents=prompt,
                config=config,
            )
        except genai_errors.APIError as exc:
            code = getattr(exc, "code", None)
            if code == 429:
                raise AIRateLimitError(details={"upstream_code": code}) from exc
            if code in (401, 403):
                raise AIAuthenticationError(details={"upstream_code": code}) from exc
            raise AIServiceError(
                "Gemini API returned an error response.",
                details={"upstream_code": code},
            ) from exc
        except (TimeoutError, OSError) as exc:
            raise AIServiceError("Network or timeout error while contacting Gemini API.") from exc
        except Exception as exc:
            raise AIServiceError("Unexpected error while invoking Gemini API.") from exc

        text = getattr(response, "text", None)
        if not text or not str(text).strip():
            raise AIInvalidResponseError(
                "Gemini returned an empty or blocked response.",
                details={"model": self._settings.gemini_model},
            )
        return str(text).strip()


def get_gemini_client(settings: Settings = Depends(get_settings)) -> AIModelClient:
    """FastAPI dependency returning the configured Gemini client."""
    return GeminiClient(settings=settings)
