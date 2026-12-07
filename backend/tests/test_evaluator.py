"""Unit tests for the 3-subject evaluation engine, structural metrics, and human review."""

import json
from pathlib import Path
from pydantic import ValidationError
import pytest

from app.core.config import Settings
from app.core.errors import InvalidInputError, NoteWiseError
from app.schemas.evaluation import EvaluationRunRequest, HumanReviewSubmitRequest
from app.services.evaluator import (
    EvaluationStore,
    compute_readability,
    execute_evaluation_run,
    get_evaluation_catalog,
    load_evaluation_subjects,
    submit_human_review,
)
from tests.test_prompt_engine import VALID_STUDY_JSON, _RecordingFakeAIClient


def _clear_json_for_subject(terms: list[str]) -> str:
    payload = json.loads(VALID_STUDY_JSON)
    payload["key_terms"] = [
        {"term": t, "definition": f"Grounded definition of {t} from notes.", "source_context": None}
        for t in terms
    ]
    return json.dumps(payload)


def test_three_subjects_and_human_verified_references_load():
    subjects = load_evaluation_subjects()
    assert [s.id for s in subjects] == [
        "cs_operating_systems",
        "bio_molecular_genetics",
        "econ_macroeconomics",
    ]
    for subj in subjects:
        assert len(subj.source_notes.split()) >= 120
        assert len(subj.human_verified_reference.reference_summary_points) == 5
        assert len(subj.human_verified_reference.reference_key_terms) >= 5
        assert len(subj.human_verified_reference.core_concepts) >= 4

    catalog = get_evaluation_catalog()
    types = {r.measurement_type for r in catalog.rubric}
    assert types == {"automated_programmatic", "human_reviewed"}


def test_compute_readability_distinguishes_simple_vs_dense_prose():
    simple = "Cats sit on mats. Dogs run fast. Birds fly high in the sky."
    dense = (
        "Electroencephalographic synchronization mechanisms modulate neurophysiological oscillations "
        "throughout corticothalamic pathways during cognitive consolidation."
    )
    ease_simple, grade_simple, words_simple = compute_readability(simple)
    ease_dense, grade_dense, _ = compute_readability(dense)

    assert words_simple == 13
    assert ease_simple > ease_dense
    assert grade_simple < grade_dense


def test_execute_evaluation_run_uses_identical_inputs_and_defers_human_scores(tmp_path: Path):
    subjects = load_evaluation_subjects()
    responses: list[str] = []
    for subj in subjects:
        responses.append("Basic prose without JSON. Summary:\n1. Short line.\n2. Another line.")
        responses.append(
            _clear_json_for_subject([k.term for k in subj.human_verified_reference.reference_key_terms])
        )

    fake_client = _RecordingFakeAIClient(responses)
    store = EvaluationStore(tmp_path / "runs.json")

    run = execute_evaluation_run(
        ai_client=fake_client,
        request=EvaluationRunRequest(difficulty="intermediate"),
        settings=Settings(gemini_api_key="unit-test-dummy-key"),
        store=store,
    )

    assert len(run.results) == 3
    assert run.basic_aggregate.structured_valid_rate_pct == 0.0
    assert run.basic_aggregate.five_line_compliance_rate_pct == 0.0
    assert run.clear_aggregate.structured_valid_rate_pct == 100.0
    assert run.clear_aggregate.five_line_compliance_rate_pct == 100.0
    assert run.clear_aggregate.avg_reference_term_coverage_pct == 100.0

    # Human-reviewed fields MUST remain pending/None until an actual human submits a review.
    assert run.clear_aggregate.reviewed_count == 0
    assert run.clear_aggregate.avg_human_accuracy is None
    assert run.clear_aggregate.avg_human_hallucination_rate_pct is None

    # Confirm Basic and CLEAR for subject 0 received identical source notes and difficulty.
    assert subjects[0].source_notes in fake_client.calls[0]["prompt"]
    assert subjects[0].source_notes in fake_client.calls[1]["prompt"]


def test_submit_human_review_persists_rubric_and_hallucination_rate(tmp_path: Path):
    fake_client = _RecordingFakeAIClient(
        [
            "Basic prose output.",
            _clear_json_for_subject(["Virtual memory", "Page table", "TLB"]),
        ]
    )
    store = EvaluationStore(tmp_path / "runs.json")
    run = execute_evaluation_run(
        ai_client=fake_client,
        request=EvaluationRunRequest(difficulty="beginner", subject_ids=["cs_operating_systems"]),
        settings=Settings(gemini_api_key="unit-test-dummy-key"),
        store=store,
    )

    updated = submit_human_review(
        run_id=run.run_id,
        review=HumanReviewSubmitRequest(
            subject_id="cs_operating_systems",
            strategy="clear",
            reviewer_name="Member 2",
            accuracy_score=5,
            relevance_score=5,
            completeness_score=4,
            readability_score=5,
            total_claims_audited=10,
            unsupported_claims_count=1,
            audit_notes="One minor phrasing extrapolation.",
        ),
        store=store,
    )

    clear_review = updated.results[0].clear.human_review
    assert clear_review.review_status == "reviewed"
    assert clear_review.hallucination_rate_pct == 10.0
    assert updated.clear_aggregate.reviewed_count == 1
    assert updated.clear_aggregate.avg_human_accuracy == 5.0
    assert updated.clear_aggregate.avg_human_hallucination_rate_pct == 10.0
    assert updated.basic_aggregate.reviewed_count == 0


def test_human_review_validation_and_missing_run_errors(tmp_path: Path):
    with pytest.raises(ValidationError):
        HumanReviewSubmitRequest(
            subject_id="cs_operating_systems",
            strategy="clear",
            reviewer_name="Reviewer",
            accuracy_score=4,
            relevance_score=4,
            completeness_score=4,
            readability_score=4,
            total_claims_audited=5,
            unsupported_claims_count=6,
        )

    store = EvaluationStore(tmp_path / "runs.json")
    with pytest.raises(NoteWiseError) as exc_info:
        store.get_run("eval_missing")
    assert exc_info.value.status_code == 404

    fake_client = _RecordingFakeAIClient([])
    with pytest.raises(InvalidInputError):
        execute_evaluation_run(
            ai_client=fake_client,
            request=EvaluationRunRequest(subject_ids=["unknown_subject"]),
            settings=Settings(gemini_api_key="unit-test-dummy-key"),
            store=store,
        )
