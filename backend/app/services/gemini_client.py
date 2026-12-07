"""Google Gemini API client wrapper using the official google-genai SDK."""

from collections.abc import Callable
import logging
import time
from typing import Any, Protocol
from fastapi import Depends
from google import genai
from google.genai import errors as genai_errors
from google.genai import types
import httpx
from pydantic import BaseModel
import requests

from app.core.config import Settings, get_settings
from app.core.errors import (
    AIAuthenticationError,
    AIConfigurationError,
    AIInvalidResponseError,
    AIRateLimitError,
    AIServiceError,
)

logger = logging.getLogger(__name__)

_TRANSIENT_HTTP_CODES = {408, 500, 502, 503, 504}
_PERMANENT_BLOCK_REASONS = {
    "SAFETY",
    "RECITATION",
    "PROHIBITED_CONTENT",
    "BLOCKLIST",
    "SPII",
}
_NETWORK_EXCEPTIONS = (
    TimeoutError,
    OSError,
    httpx.HTTPError,
    requests.exceptions.RequestException,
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


def _safe_error_summary(exc: genai_errors.APIError) -> str:
    """Return a concise upstream error message without leaking sensitive details."""
    raw_msg = getattr(exc, "message", None)
    if not raw_msg:
        return "Upstream API error."
    cleaned = " ".join(str(raw_msg).split())
    return cleaned[:220]


def _extract_block_or_finish_reason(response: Any) -> str | None:
    """Extract candidate finish_reason or prompt_feedback block_reason if non-normal."""
    prompt_feedback = getattr(response, "prompt_feedback", None)
    block_reason = getattr(prompt_feedback, "block_reason", None)
    if block_reason:
        return str(getattr(block_reason, "name", block_reason)).upper()

    candidates = getattr(response, "candidates", None) or []
    if candidates:
        finish_reason = getattr(candidates[0], "finish_reason", None)
        if finish_reason:
            reason_str = str(getattr(finish_reason, "name", finish_reason)).upper()
            if reason_str not in {"STOP", "FINISH_REASON_UNSPECIFIED"}:
                return reason_str
    return None


class GeminiClient:
    """Error-resilient wrapper around the official google-genai Client with bounded retries."""

    def __init__(
        self,
        settings: Settings,
        sdk_client: Any | None = None,
        max_retries: int = 2,
        base_backoff_seconds: float = 0.5,
        sleep_fn: Callable[[float], None] = time.sleep,
    ) -> None:
        self._settings = settings
        self._sdk_client = sdk_client
        self._max_retries = max(0, max_retries)
        self._base_backoff_seconds = max(0.0, base_backoff_seconds)
        self._sleep = sleep_fn

    def _get_client(self) -> Any:
        if not self._settings.gemini_configured:
            raise AIConfigurationError(
                "GEMINI_API_KEY is missing or still set to the placeholder value. "
                "Set a valid key in backend/.env."
            )
        if self._sdk_client is None:
            self._sdk_client = genai.Client(api_key=self._settings.gemini_api_key.strip())
        return self._sdk_client

    def _sleep_before_retry(self, attempt: int) -> None:
        if self._base_backoff_seconds > 0:
            self._sleep(self._base_backoff_seconds * (2**attempt))

    def generate(
        self,
        *,
        prompt: str,
        system_instruction: str | None = None,
        temperature: float = 0.2,
        response_schema: type[BaseModel] | None = None,
    ) -> str:
        """Call Gemini generate_content with bounded transient retries and clear error mapping."""
        client = self._get_client()

        config_kwargs: dict[str, Any] = {"temperature": temperature}
        if system_instruction:
            config_kwargs["system_instruction"] = system_instruction
        if response_schema is not None:
            config_kwargs["response_mime_type"] = "application/json"
            config_kwargs["response_schema"] = response_schema

        config = types.GenerateContentConfig(**config_kwargs)
        total_attempts = self._max_retries + 1

        for attempt in range(total_attempts):
            try:
                response = client.models.generate_content(
                    model=self._settings.gemini_model,
                    contents=prompt,
                    config=config,
                )
            except genai_errors.APIError as exc:
                code = getattr(exc, "code", None)
                if code == 429:
                    raise AIRateLimitError(
                        "Gemini API quota or rate limit exceeded. Wait briefly and try again.",
                        details={"upstream_code": code},
                    ) from exc
                if code in (401, 403):
                    raise AIAuthenticationError(details={"upstream_code": code}) from exc
                if code == 404:
                    raise AIServiceError(
                        f"Configured Gemini model '{self._settings.gemini_model}' was not found or is unavailable.",
                        details={"upstream_code": code, "model": self._settings.gemini_model},
                    ) from exc
                if code == 400:
                    raise AIServiceError(
                        f"Gemini rejected the request payload: {_safe_error_summary(exc)}",
                        details={"upstream_code": code},
                    ) from exc

                is_transient = code in _TRANSIENT_HTTP_CODES
                if is_transient and attempt < self._max_retries:
                    logger.warning(
                        "Transient Gemini APIError (code=%s, attempt=%d/%d); retrying.",
                        code,
                        attempt + 1,
                        total_attempts,
                    )
                    self._sleep_before_retry(attempt)
                    continue

                raise AIServiceError(
                    f"Gemini API temporarily failed (HTTP {code or 'unknown'}). Please try again.",
                    details={"upstream_code": code, "attempts": attempt + 1},
                ) from exc
            except _NETWORK_EXCEPTIONS as exc:
                if attempt < self._max_retries:
                    logger.warning(
                        "Transient network/timeout error (%s, attempt=%d/%d); retrying.",
                        type(exc).__name__,
                        attempt + 1,
                        total_attempts,
                    )
                    self._sleep_before_retry(attempt)
                    continue
                raise AIServiceError(
                    "Network or timeout error while contacting Gemini API. Please retry.",
                    details={"error_type": type(exc).__name__, "attempts": attempt + 1},
                ) from exc
            except Exception as exc:
                logger.exception("Unexpected non-network Gemini client exception: %s", type(exc).__name__)
                raise AIServiceError(
                    f"Unexpected error while invoking Gemini API ({type(exc).__name__}).",
                    details={"error_type": type(exc).__name__},
                ) from exc

            try:
                raw_text = getattr(response, "text", None)
            except Exception:
                raw_text = None

            if raw_text and str(raw_text).strip():
                return str(raw_text).strip()

            reason = _extract_block_or_finish_reason(response)
            if reason in _PERMANENT_BLOCK_REASONS:
                raise AIInvalidResponseError(
                    f"Gemini blocked the response (reason: {reason}). Adjust or simplify the input notes.",
                    details={"model": self._settings.gemini_model, "reason": reason},
                )
            if reason == "MAX_TOKENS":
                raise AIInvalidResponseError(
                    "Gemini response reached MAX_TOKENS before completing output. Try shorter lecture notes.",
                    details={"model": self._settings.gemini_model, "reason": reason},
                )

            if attempt < self._max_retries:
                logger.warning(
                    "Gemini returned empty text (reason=%s, attempt=%d/%d); retrying.",
                    reason,
                    attempt + 1,
                    total_attempts,
                )
                self._sleep_before_retry(attempt)
                continue

            raise AIInvalidResponseError(
                "Gemini returned an empty response. Please try generating again.",
                details={"model": self._settings.gemini_model, "reason": reason or "EMPTY_TEXT"},
            )

        raise AIServiceError("Gemini generation failed after exhausting retry attempts.")


def get_gemini_client(settings: Settings = Depends(get_settings)) -> AIModelClient:
    """FastAPI dependency returning the configured Gemini client."""
    return GeminiClient(settings=settings)
