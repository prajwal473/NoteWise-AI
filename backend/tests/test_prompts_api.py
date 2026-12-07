"""API integration tests for prompt strategy inspection and comparison endpoints."""

from fastapi.testclient import TestClient

from app.core.errors import AIConfigurationError, AIRateLimitError
from app.main import app
from app.services.gemini_client import get_gemini_client
from tests.test_prompt_engine import SAMPLE_NOTES, VALID_STUDY_JSON, _RecordingFakeAIClient

client = TestClient(app)


def test_get_prompt_strategies_endpoint():
    response = client.get("/api/prompts/strategies")
    assert response.status_code == 200
    payload = response.json()
    assert len(payload) == 5
    assert [item["id"] for item in payload] == ["basic", "role", "few_shot", "structured", "clear"]
    assert payload[4]["clear_breakdown"] is not None


def test_compare_prompts_endpoint_success_with_mock_di():
    fake_client = _RecordingFakeAIClient(
        [
            "Basic plain-text output without strict JSON.",
            VALID_STUDY_JSON,
        ]
    )
    app.dependency_overrides[get_gemini_client] = lambda: fake_client
    try:
        response = client.post(
            "/api/prompts/compare",
            json={"text": SAMPLE_NOTES, "difficulty": "beginner"},
        )
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200
    data = response.json()
    assert data["difficulty"] == "beginner"
    assert data["is_input_sufficient"] is True
    assert data["basic"]["structured_valid"] is False
    assert data["optimized_clear"]["structured_valid"] is True
    assert data["optimized_clear"]["five_line_compliant"] is True
    assert len(data["optimized_clear"]["parsed_study_pack"]["five_line_summary"]) == 5


def test_compare_prompts_flags_insufficient_input():
    fake_client = _RecordingFakeAIClient(["Short prose", VALID_STUDY_JSON])
    app.dependency_overrides[get_gemini_client] = lambda: fake_client
    try:
        response = client.post(
            "/api/prompts/compare",
            json={"text": "Brief note on TLB.", "difficulty": "intermediate"},
        )
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200
    data = response.json()
    assert data["is_input_sufficient"] is False
    assert data["insufficiency_reason"] is not None


def test_compare_prompts_maps_missing_api_key_and_rate_limit():
    class _MissingKeyClient:
        def generate(self, **kwargs) -> str:
            raise AIConfigurationError()

    app.dependency_overrides[get_gemini_client] = lambda: _MissingKeyClient()
    try:
        resp_missing = client.post(
            "/api/prompts/compare",
            json={"text": SAMPLE_NOTES, "difficulty": "intermediate"},
        )
    finally:
        app.dependency_overrides.clear()

    assert resp_missing.status_code == 503
    assert resp_missing.json()["error_code"] == "GEMINI_NOT_CONFIGURED"

    class _RateLimitClient:
        def generate(self, **kwargs) -> str:
            raise AIRateLimitError()

    app.dependency_overrides[get_gemini_client] = lambda: _RateLimitClient()
    try:
        resp_rate = client.post(
            "/api/prompts/compare",
            json={"text": SAMPLE_NOTES, "difficulty": "intermediate"},
        )
    finally:
        app.dependency_overrides.clear()

    assert resp_rate.status_code == 429
    assert resp_rate.json()["error_code"] == "AI_RATE_LIMIT"


def test_compare_prompts_rejects_malformed_clear_response():
    fake_client = _RecordingFakeAIClient(["Basic prose", "{bad json"])
    app.dependency_overrides[get_gemini_client] = lambda: fake_client
    try:
        response = client.post(
            "/api/prompts/compare",
            json={"text": SAMPLE_NOTES, "difficulty": "advanced"},
        )
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 502
    assert response.json()["error_code"] == "AI_INVALID_RESPONSE"
