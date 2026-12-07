"""API integration tests for Milestone 5 single-strategy run and evaluation endpoints."""

from pathlib import Path
from fastapi.testclient import TestClient
import pytest

from app.core.errors import AIRateLimitError
from app.main import app
from app.services.evaluator import EvaluationStore, get_evaluation_store
from app.services.gemini_client import get_gemini_client
from tests.test_prompt_engine import SAMPLE_NOTES, VALID_STUDY_JSON, _RecordingFakeAIClient

client = TestClient(app)


@pytest.mark.parametrize("strategy", ["basic", "role", "few_shot", "structured", "clear"])
def test_post_prompts_run_all_five_strategies(strategy: str):
    output = "Basic prose output without JSON." if strategy == "basic" else VALID_STUDY_JSON
    fake_client = _RecordingFakeAIClient([output])
    app.dependency_overrides[get_gemini_client] = lambda: fake_client
    try:
        response = client.post(
            "/api/prompts/run",
            json={"text": SAMPLE_NOTES, "difficulty": "intermediate", "strategy": strategy},
        )
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200
    data = response.json()
    assert data["result"]["strategy"] == strategy
    if strategy == "basic":
        assert data["result"]["structured_valid"] is False
    else:
        assert data["result"]["structured_valid"] is True
        assert data["result"]["five_line_compliant"] is True


def test_evaluation_catalog_run_and_human_review_flow(tmp_path: Path):
    catalog_resp = client.get("/api/evaluation/subjects")
    assert catalog_resp.status_code == 200
    catalog = catalog_resp.json()
    assert len(catalog["subjects"]) == 3
    assert len(catalog["rubric"]) >= 5

    store = EvaluationStore(tmp_path / "runs.json")
    fake_client = _RecordingFakeAIClient(
        [
            "Basic prose output.",
            VALID_STUDY_JSON,
        ]
    )
    app.dependency_overrides[get_gemini_client] = lambda: fake_client
    app.dependency_overrides[get_evaluation_store] = lambda: store
    try:
        run_resp = client.post(
            "/api/evaluation/run",
            json={"difficulty": "intermediate", "subject_ids": ["cs_operating_systems"]},
        )
        assert run_resp.status_code == 200
        run_data = run_resp.json()
        run_id = run_data["run_id"]
        assert run_data["clear_aggregate"]["five_line_compliance_rate_pct"] == 100.0
        assert run_data["clear_aggregate"]["avg_human_accuracy"] is None

        list_resp = client.get("/api/evaluation/runs")
        assert list_resp.status_code == 200
        assert len(list_resp.json()) == 1

        review_resp = client.post(
            f"/api/evaluation/runs/{run_id}/review",
            json={
                "subject_id": "cs_operating_systems",
                "strategy": "clear",
                "reviewer_name": "Prajwal",
                "accuracy_score": 5,
                "relevance_score": 5,
                "completeness_score": 5,
                "readability_score": 4,
                "total_claims_audited": 8,
                "unsupported_claims_count": 0,
                "audit_notes": "All claims grounded.",
            },
        )
        assert review_resp.status_code == 200
        reviewed = review_resp.json()
        assert reviewed["clear_aggregate"]["reviewed_count"] == 1
        assert reviewed["clear_aggregate"]["avg_human_hallucination_rate_pct"] == 0.0
    finally:
        app.dependency_overrides.clear()


def test_evaluation_run_propagates_gemini_rate_limit(tmp_path: Path):
    class _RateLimitClient:
        def generate(self, **kwargs) -> str:
            raise AIRateLimitError()

    store = EvaluationStore(tmp_path / "runs.json")
    app.dependency_overrides[get_gemini_client] = lambda: _RateLimitClient()
    app.dependency_overrides[get_evaluation_store] = lambda: store
    try:
        resp = client.post(
            "/api/evaluation/run",
            json={"difficulty": "beginner", "subject_ids": ["cs_operating_systems"]},
        )
        assert resp.status_code == 429
        assert resp.json()["error_code"] == "AI_RATE_LIMIT"
    finally:
        app.dependency_overrides.clear()
