"""Unit tests for GeminiClient configuration, schema forwarding, and error mapping."""

from types import SimpleNamespace
from google.genai import errors as genai_errors
import pytest

from app.core.config import Settings
from app.core.errors import (
    AIAuthenticationError,
    AIConfigurationError,
    AIInvalidResponseError,
    AIRateLimitError,
    AIServiceError,
)
from app.schemas.study_pack import StudyPackOutput
from app.services.gemini_client import GeminiClient


class _FakeModels:
    def __init__(self, response=None, exc: Exception | None = None) -> None:
        self._response = response
        self._exc = exc
        self.calls: list[dict] = []

    def generate_content(self, **kwargs):
        self.calls.append(kwargs)
        if self._exc is not None:
            raise self._exc
        return self._response


class _FakeSDKClient:
    def __init__(self, models: _FakeModels) -> None:
        self.models = models


def test_gemini_client_rejects_missing_or_placeholder_key():
    client_empty = GeminiClient(Settings(gemini_api_key=""))
    with pytest.raises(AIConfigurationError):
        client_empty.generate(prompt="hello")

    client_placeholder = GeminiClient(Settings(gemini_api_key="your_gemini_api_key_here"))
    with pytest.raises(AIConfigurationError):
        client_placeholder.generate(prompt="hello")


def test_gemini_client_forwards_structured_schema_and_returns_text():
    fake_models = _FakeModels(response=SimpleNamespace(text='{"ok": true}'))
    client = GeminiClient(
        Settings(gemini_api_key="unit-test-dummy-key", gemini_model="gemini-2.5-flash"),
        sdk_client=_FakeSDKClient(fake_models),
    )

    output = client.generate(
        prompt="Simplify notes",
        system_instruction="Stay grounded",
        temperature=0.2,
        response_schema=StudyPackOutput,
    )

    assert output == '{"ok": true}'
    call = fake_models.calls[0]
    assert call["model"] == "gemini-2.5-flash"
    assert call["config"].response_mime_type == "application/json"
    assert call["config"].response_schema is StudyPackOutput


def test_gemini_client_maps_429_to_rate_limit_error():
    exc = genai_errors.APIError(429, {"error": {"message": "Rate limit"}})
    client = GeminiClient(
        Settings(gemini_api_key="unit-test-dummy-key"),
        sdk_client=_FakeSDKClient(_FakeModels(exc=exc)),
    )
    with pytest.raises(AIRateLimitError):
        client.generate(prompt="hello")


@pytest.mark.parametrize("status_code", [401, 403])
def test_gemini_client_maps_auth_errors(status_code: int):
    exc = genai_errors.APIError(status_code, {"error": {"message": "Unauthorized"}})
    client = GeminiClient(
        Settings(gemini_api_key="unit-test-dummy-key"),
        sdk_client=_FakeSDKClient(_FakeModels(exc=exc)),
    )
    with pytest.raises(AIAuthenticationError):
        client.generate(prompt="hello")


def test_gemini_client_maps_500_and_timeout_to_service_error():
    exc_500 = genai_errors.APIError(500, {"error": {"message": "Server error"}})
    client_500 = GeminiClient(
        Settings(gemini_api_key="unit-test-dummy-key"),
        sdk_client=_FakeSDKClient(_FakeModels(exc=exc_500)),
    )
    with pytest.raises(AIServiceError):
        client_500.generate(prompt="hello")

    client_timeout = GeminiClient(
        Settings(gemini_api_key="unit-test-dummy-key"),
        sdk_client=_FakeSDKClient(_FakeModels(exc=TimeoutError("timed out"))),
    )
    with pytest.raises(AIServiceError):
        client_timeout.generate(prompt="hello")


def test_gemini_client_rejects_empty_response():
    client = GeminiClient(
        Settings(gemini_api_key="unit-test-dummy-key"),
        sdk_client=_FakeSDKClient(_FakeModels(response=SimpleNamespace(text="   "))),
    )
    with pytest.raises(AIInvalidResponseError):
        client.generate(prompt="hello")
