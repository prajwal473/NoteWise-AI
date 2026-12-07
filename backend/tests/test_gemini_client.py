"""Unit tests for GeminiClient configuration, schema forwarding, retries, and error mapping."""

from types import SimpleNamespace
from google.genai import errors as genai_errors
import httpx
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
    def __init__(self, response=None, exc: Exception | None = None, outcomes: list | None = None) -> None:
        self._response = response
        self._exc = exc
        self._outcomes = list(outcomes) if outcomes is not None else None
        self.calls: list[dict] = []

    def generate_content(self, **kwargs):
        self.calls.append(kwargs)
        if self._outcomes is not None:
            outcome = self._outcomes.pop(0)
            if isinstance(outcome, Exception):
                raise outcome
            return outcome
        if self._exc is not None:
            raise self._exc
        return self._response


class _FakeSDKClient:
    def __init__(self, models: _FakeModels) -> None:
        self.models = models


def _client_with_models(models: _FakeModels, **kwargs) -> GeminiClient:
    return GeminiClient(
        Settings(gemini_api_key="unit-test-dummy-key", gemini_model="gemini-2.5-flash"),
        sdk_client=_FakeSDKClient(models),
        sleep_fn=lambda _: None,
        **kwargs,
    )


def test_gemini_client_rejects_missing_or_placeholder_key():
    client_empty = GeminiClient(Settings(gemini_api_key=""), sleep_fn=lambda _: None)
    with pytest.raises(AIConfigurationError):
        client_empty.generate(prompt="hello")

    client_placeholder = GeminiClient(
        Settings(gemini_api_key="your_gemini_api_key_here"), sleep_fn=lambda _: None
    )
    with pytest.raises(AIConfigurationError):
        client_placeholder.generate(prompt="hello")


def test_gemini_client_forwards_structured_schema_and_returns_text():
    fake_models = _FakeModels(response=SimpleNamespace(text='{"ok": true}'))
    client = _client_with_models(fake_models)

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


def test_gemini_client_maps_429_without_retrying():
    fake_models = _FakeModels(exc=genai_errors.APIError(429, {"error": {"message": "Rate limit"}}))
    client = _client_with_models(fake_models)
    with pytest.raises(AIRateLimitError):
        client.generate(prompt="hello")
    assert len(fake_models.calls) == 1


@pytest.mark.parametrize("status_code", [401, 403])
def test_gemini_client_maps_auth_errors_without_retrying(status_code: int):
    fake_models = _FakeModels(
        exc=genai_errors.APIError(status_code, {"error": {"message": "Unauthorized"}})
    )
    client = _client_with_models(fake_models)
    with pytest.raises(AIAuthenticationError):
        client.generate(prompt="hello")
    assert len(fake_models.calls) == 1


def test_gemini_client_does_not_retry_400_or_404_and_gives_clear_message():
    models_404 = _FakeModels(exc=genai_errors.APIError(404, {"error": {"message": "Not found"}}))
    with pytest.raises(AIServiceError) as exc_404:
        _client_with_models(models_404).generate(prompt="hello")
    assert len(models_404.calls) == 1
    assert "not found" in exc_404.value.message.lower()

    models_400 = _FakeModels(exc=genai_errors.APIError(400, {"error": {"message": "Bad schema"}}))
    with pytest.raises(AIServiceError) as exc_400:
        _client_with_models(models_400).generate(prompt="hello")
    assert len(models_400.calls) == 1
    assert "Bad schema" in exc_400.value.message


def test_gemini_client_retries_transient_503_and_httpx_timeout_then_succeeds():
    models_503 = _FakeModels(
        outcomes=[
            genai_errors.APIError(503, {"error": {"message": "Overloaded"}}),
            SimpleNamespace(text='{"recovered": true}'),
        ]
    )
    assert _client_with_models(models_503).generate(prompt="hello") == '{"recovered": true}'
    assert len(models_503.calls) == 2

    models_httpx = _FakeModels(
        outcomes=[
            httpx.ReadTimeout("timed out"),
            SimpleNamespace(text='{"recovered": "timeout"}'),
        ]
    )
    assert _client_with_models(models_httpx).generate(prompt="hello") == '{"recovered": "timeout"}'
    assert len(models_httpx.calls) == 2


def test_gemini_client_retries_transient_empty_response_then_succeeds():
    models = _FakeModels(
        outcomes=[
            SimpleNamespace(text="  ", candidates=[], prompt_feedback=None),
            SimpleNamespace(text='{"ok": 1}'),
        ]
    )
    assert _client_with_models(models).generate(prompt="hello") == '{"ok": 1}'
    assert len(models.calls) == 2


def test_gemini_client_maps_500_and_timeout_after_bounded_retries():
    models_500 = _FakeModels(exc=genai_errors.APIError(500, {"error": {"message": "Server error"}}))
    with pytest.raises(AIServiceError):
        _client_with_models(models_500, max_retries=2).generate(prompt="hello")
    assert len(models_500.calls) == 3

    models_timeout = _FakeModels(exc=TimeoutError("timed out"))
    with pytest.raises(AIServiceError):
        _client_with_models(models_timeout, max_retries=2).generate(prompt="hello")
    assert len(models_timeout.calls) == 3


def test_gemini_client_does_not_retry_safety_or_max_tokens_and_reports_reason():
    models_safety = _FakeModels(
        response=SimpleNamespace(
            text="",
            prompt_feedback=SimpleNamespace(block_reason="SAFETY"),
            candidates=[],
        )
    )
    with pytest.raises(AIInvalidResponseError) as exc_safety:
        _client_with_models(models_safety).generate(prompt="hello")
    assert len(models_safety.calls) == 1
    assert "SAFETY" in exc_safety.value.message

    models_max_tokens = _FakeModels(
        response=SimpleNamespace(
            text="",
            prompt_feedback=None,
            candidates=[SimpleNamespace(finish_reason="MAX_TOKENS")],
        )
    )
    with pytest.raises(AIInvalidResponseError) as exc_tokens:
        _client_with_models(models_max_tokens).generate(prompt="hello")
    assert len(models_max_tokens.calls) == 1
    assert "MAX_TOKENS" in exc_tokens.value.message


def test_gemini_client_rejects_empty_response_after_retries():
    models_empty = _FakeModels(response=SimpleNamespace(text="   ", candidates=[], prompt_feedback=None))
    with pytest.raises(AIInvalidResponseError):
        _client_with_models(models_empty, max_retries=2).generate(prompt="hello")
    assert len(models_empty.calls) == 3
