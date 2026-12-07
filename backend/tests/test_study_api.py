"""API integration tests for Milestone 3 study generation and section regeneration endpoints."""

import json
from fastapi.testclient import TestClient

from app.core.errors import AIConfigurationError, AIRateLimitError, AIServiceError
from app.main import app
from app.services.gemini_client import get_gemini_client
from tests.test_prompt_engine import SAMPLE_NOTES, VALID_STUDY_JSON, _RecordingFakeAIClient

client = TestClient(app)


def test_post_study_generate_success():
    fake_client = _RecordingFakeAIClient([VALID_STUDY_JSON])
    app.dependency_overrides[get_gemini_client] = lambda: fake_client
    try:
        response = client.post(
            "/api/study/generate",
            json={
                "text": SAMPLE_NOTES,
                "difficulty": "beginner",
                "prompt_strategy": "clear",
                "title": "Lecture 5: Virtual Memory",
            },
        )
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200
    data = response.json()
    assert data["title"] == "Lecture 5: Virtual Memory"
    assert data["difficulty"] == "beginner"
    assert data["prompt_strategy"] == "clear"
    assert len(data["study_pack"]["five_line_summary"]) == 5
    assert len(data["study_pack"]["simplified_notes"]) >= 1
    assert len(data["study_pack"]["key_terms"]) >= 1
    assert len(data["study_pack"]["flashcards"]) >= 1
    assert len(data["source_fidelity_notes"]) >= 2


def test_post_study_generate_rejects_insufficient_source():
    fake_client = _RecordingFakeAIClient([])
    app.dependency_overrides[get_gemini_client] = lambda: fake_client
    try:
        response = client.post(
            "/api/study/generate",
            json={"text": "Too short.", "difficulty": "intermediate"},
        )
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 400
    assert response.json()["error_code"] == "INSUFFICIENT_SOURCE_MATERIAL"


def test_post_study_generate_handles_malformed_and_upstream_errors():
    bad_json_client = _RecordingFakeAIClient(["not valid json"])
    app.dependency_overrides[get_gemini_client] = lambda: bad_json_client
    try:
        bad_resp = client.post(
            "/api/study/generate",
            json={"text": SAMPLE_NOTES, "difficulty": "advanced"},
        )
    finally:
        app.dependency_overrides.clear()
    assert bad_resp.status_code == 502
    assert bad_resp.json()["error_code"] == "AI_INVALID_RESPONSE"

    class _ErrorClient:
        def __init__(self, exc: Exception) -> None:
            self._exc = exc

        def generate(self, **kwargs) -> str:
            raise self._exc

    for exc, expected_status, expected_code in [
        (AIConfigurationError(), 503, "GEMINI_NOT_CONFIGURED"),
        (AIRateLimitError(), 429, "AI_RATE_LIMIT"),
        (AIServiceError(), 502, "AI_SERVICE_ERROR"),
    ]:
        app.dependency_overrides[get_gemini_client] = lambda e=exc: _ErrorClient(e)
        try:
            err_resp = client.post(
                "/api/study/generate",
                json={"text": SAMPLE_NOTES, "difficulty": "intermediate"},
            )
        finally:
            app.dependency_overrides.clear()
        assert err_resp.status_code == expected_status
        assert err_resp.json()["error_code"] == expected_code


def test_post_regenerate_section_endpoint():
    regen_payload = {
        "flashcards": [
            {
                "question": "What does the page table map?",
                "answer": "Virtual page numbers to physical RAM frame numbers.",
                "topic": "Virtual Memory",
            },
            {
                "question": "What happens on a TLB hit?",
                "answer": "Address translation uses the TLB cache without an extra page-table lookup.",
                "topic": "Virtual Memory",
            },
        ]
    }
    fake_client = _RecordingFakeAIClient([json.dumps(regen_payload)])
    app.dependency_overrides[get_gemini_client] = lambda: fake_client
    try:
        response = client.post(
            "/api/study/regenerate-section",
            json={
                "text": SAMPLE_NOTES,
                "difficulty": "intermediate",
                "section": "flashcards",
                "prompt_strategy": "clear",
            },
        )
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200
    data = response.json()
    assert data["section"] == "flashcards"
    assert len(data["flashcards"]) == 2
    assert data["simplified_notes"] is None
    assert data["key_terms"] is None
    assert data["five_line_summary"] is None


def test_post_regenerate_section_rejects_invalid_section_name():
    response = client.post(
        "/api/study/regenerate-section",
        json={
            "text": SAMPLE_NOTES,
            "difficulty": "intermediate",
            "section": "quiz",
        },
    )
    assert response.status_code == 422
    assert response.json()["error_code"] == "REQUEST_VALIDATION_ERROR"
