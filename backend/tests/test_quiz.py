"""Unit and API integration tests for optional Quiz Mode."""

import json
from fastapi.testclient import TestClient

from app.main import app
from app.services.gemini_client import get_gemini_client
from tests.test_prompt_engine import SAMPLE_NOTES, _RecordingFakeAIClient

client = TestClient(app)

VALID_QUIZ_JSON = json.dumps(
    {
        "questions": [
            {
                "id": "q1",
                "question": "Which hardware component translates virtual pages using the page table?",
                "options": [
                    "Memory Management Unit (MMU)",
                    "Arithmetic Logic Unit (ALU)",
                    "Direct Memory Access (DMA)",
                    "Interrupt Vector Table",
                ],
                "correct_option_index": 0,
                "grounded_explanation": "The notes state that the MMU uses a page table to translate virtual pages into physical frames.",
            },
            {
                "id": "q2",
                "question": "What is the purpose of the TLB?",
                "options": [
                    "Store permanent files on disk",
                    "Cache recent virtual-to-physical translations",
                    "Allocate CPU scheduling time slices",
                    "Encrypt RAM contents",
                ],
                "correct_option_index": 1,
                "grounded_explanation": "The lecture notes explain that the TLB caches recent translations to avoid extra memory lookups.",
            },
        ]
    }
)


def test_quiz_generate_and_grade_flow():
    fake_client = _RecordingFakeAIClient([VALID_QUIZ_JSON])
    app.dependency_overrides[get_gemini_client] = lambda: fake_client
    try:
        gen_resp = client.post(
            "/api/quiz/generate",
            json={"text": SAMPLE_NOTES, "difficulty": "intermediate", "num_questions": 3},
        )
    finally:
        app.dependency_overrides.clear()

    assert gen_resp.status_code == 200
    questions = gen_resp.json()["questions"]
    assert len(questions) == 2

    grade_resp = client.post(
        "/api/quiz/grade",
        json={"questions": questions, "answers": {"q1": 0, "q2": 2}},
    )
    assert grade_resp.status_code == 200
    graded = grade_resp.json()
    assert graded["score"] == 1
    assert graded["total"] == 2
    assert graded["percentage"] == 50.0
    assert graded["feedback"][0]["is_correct"] is True
    assert graded["feedback"][1]["is_correct"] is False
    assert "TLB caches recent translations" in graded["feedback"][1]["grounded_explanation"]


def test_quiz_generate_rejects_insufficient_source_and_malformed_json():
    fake_client = _RecordingFakeAIClient([])
    app.dependency_overrides[get_gemini_client] = lambda: fake_client
    try:
        short_resp = client.post(
            "/api/quiz/generate",
            json={"text": "Too short.", "difficulty": "beginner"},
        )
        assert short_resp.status_code == 400
        assert short_resp.json()["error_code"] == "INSUFFICIENT_SOURCE_MATERIAL"
    finally:
        app.dependency_overrides.clear()

    bad_client = _RecordingFakeAIClient(["{invalid"])
    app.dependency_overrides[get_gemini_client] = lambda: bad_client
    try:
        bad_resp = client.post(
            "/api/quiz/generate",
            json={"text": SAMPLE_NOTES, "difficulty": "beginner"},
        )
        assert bad_resp.status_code == 502
        assert bad_resp.json()["error_code"] == "AI_INVALID_RESPONSE"
    finally:
        app.dependency_overrides.clear()
