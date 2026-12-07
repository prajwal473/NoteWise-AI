"""Reproducible 3-subject evaluation engine with automated checks and human-review persistence."""

from datetime import datetime, timezone
import json
from pathlib import Path
import re
from uuid import uuid4
from fastapi import Depends

from app.core.config import BACKEND_DIR, Settings, get_settings
from app.core.errors import InvalidInputError, NoteWiseError
from app.schemas.evaluation import (
    AutomatedMetrics,
    EvaluatedPromptOutput,
    EvaluatedStrategy,
    EvaluationCatalogResponse,
    EvaluationRun,
    EvaluationRunRequest,
    EvaluationSubject,
    HumanVerifiedReference,
    HumanReviewRecord,
    HumanReviewSubmitRequest,
    RubricCriterion,
    StrategyAggregateStats,
    SubjectEvaluationResult,
)
from app.schemas.prompts import PromptComparisonSide
from app.services.gemini_client import AIModelClient, get_gemini_client
from app.services.prompt_engine import compare_basic_vs_clear

SUBJECTS_PATH = BACKEND_DIR / "data" / "evaluation_subjects.json"
DEFAULT_RUNS_PATH = BACKEND_DIR / "data" / "evaluation_results" / "runs.json"

EVALUATION_RUBRIC: list[RubricCriterion] = [
    RubricCriterion(
        metric="Structured Output Validity",
        scale="Pass / Fail (%)",
        measurement_type="automated_programmatic",
        description="Programmatic check verifying valid JSON conforming strictly to StudyPackOutput.",
    ),
    RubricCriterion(
        metric="Five-Line Summary Compliance",
        scale="Pass / Fail (%)",
        measurement_type="automated_programmatic",
        description="Programmatic check verifying five_line_summary contains exactly 5 non-empty lines.",
    ),
    RubricCriterion(
        metric="Automated Term Coverage",
        scale="0–100%",
        measurement_type="automated_programmatic",
        description="Lexical presence of human-verified reference key terms in the generated output (recall proxy only).",
    ),
    RubricCriterion(
        metric="Flesch Reading Ease",
        scale="Index (~0–100)",
        measurement_type="automated_programmatic",
        description="Deterministic readability formula over generated explanatory text (higher = easier to read).",
    ),
    RubricCriterion(
        metric="Accuracy (Rubric)",
        scale="1–5",
        measurement_type="human_reviewed",
        description="Human judgment of factual alignment with source notes and human-verified reference answers.",
    ),
    RubricCriterion(
        metric="Relevance (Rubric)",
        scale="1–5",
        measurement_type="human_reviewed",
        description="Human judgment of focus on core lecture concepts without off-topic filler.",
    ),
    RubricCriterion(
        metric="Completeness (Rubric)",
        scale="1–5",
        measurement_type="human_reviewed",
        description="Human judgment of coverage across all human-verified core concepts and key terms.",
    ),
    RubricCriterion(
        metric="Readability (Rubric)",
        scale="1–5",
        measurement_type="human_reviewed",
        description="Human judgment of clarity and calibration to Beginner / Intermediate / Advanced difficulty.",
    ),
    RubricCriterion(
        metric="Hallucination Rate",
        scale="0–100%",
        measurement_type="human_reviewed",
        description="Manual claim audit: (unsupported claims / total claims audited) * 100.",
    ),
]


def load_evaluation_subjects(path: Path = SUBJECTS_PATH) -> list[EvaluationSubject]:
    """Load the three curated academic subjects and their human-verified references."""
    raw = json.loads(path.read_text(encoding="utf-8"))
    return [EvaluationSubject.model_validate(item) for item in raw]


def get_evaluation_catalog() -> EvaluationCatalogResponse:
    """Return subjects, human-verified reference material, and evaluation rubric."""
    return EvaluationCatalogResponse(
        subjects=load_evaluation_subjects(),
        rubric=EVALUATION_RUBRIC,
    )


def _count_syllables(word: str) -> int:
    cleaned = re.sub(r"[^a-z]", "", word.lower())
    if not cleaned:
        return 0
    if len(cleaned) <= 3:
        return 1
    cleaned = re.sub(r"(?:[^laeiouy]es|ed|[^laeiouy]e)$", "", cleaned)
    cleaned = re.sub(r"^y", "", cleaned)
    groups = re.findall(r"[aeiouy]{1,2}", cleaned)
    return max(1, len(groups))


def compute_readability(text: str) -> tuple[float, float, int]:
    """Compute Flesch Reading Ease, Flesch-Kincaid Grade, and word count deterministically."""
    words = re.findall(r"[A-Za-z0-9']+", text)
    word_count = len(words)
    if word_count == 0:
        return 0.0, 0.0, 0

    sentence_parts = [s.strip() for s in re.split(r"[.!?]+|\n+", text) if s.strip()]
    sentence_count = max(1, len(sentence_parts))
    syllables = sum(max(1, _count_syllables(w)) for w in words)

    words_per_sentence = word_count / sentence_count
    syllables_per_word = syllables / word_count

    reading_ease = 206.835 - (1.015 * words_per_sentence) - (84.6 * syllables_per_word)
    fk_grade = (0.39 * words_per_sentence) + (11.8 * syllables_per_word) - 15.59

    return round(reading_ease, 2), round(max(0.0, fk_grade), 2), word_count


def _extract_prose_for_readability(side: PromptComparisonSide) -> str:
    if side.parsed_study_pack is None:
        return side.raw_output
    parts: list[str] = []
    for concept in side.parsed_study_pack.simplified_notes:
        parts.append(concept.source_explanation)
    parts.extend(side.parsed_study_pack.five_line_summary)
    return " ".join(parts)


def compute_reference_term_coverage(
    side: PromptComparisonSide,
    reference: HumanVerifiedReference,
) -> tuple[float, list[str]]:
    """Measure lexical presence of human-verified reference terms in the generated output."""
    if side.parsed_study_pack is not None:
        searchable_parts = [
            *(c.heading for c in side.parsed_study_pack.simplified_notes),
            *(c.source_explanation for c in side.parsed_study_pack.simplified_notes),
            *(t for c in side.parsed_study_pack.simplified_notes for t in c.preserved_terms),
            *(k.term for k in side.parsed_study_pack.key_terms),
            *(k.definition for k in side.parsed_study_pack.key_terms),
            *side.parsed_study_pack.five_line_summary,
        ]
        haystack = " ".join(searchable_parts).lower()
    else:
        haystack = side.raw_output.lower()

    matched: list[str] = []
    for ref in reference.reference_key_terms:
        full_term = ref.term.lower()
        # Support matching either full term or parenthetical acronym/base (e.g., "TLB" in "Translation Lookaside Buffer (TLB)").
        base_term = re.sub(r"\s*\([^)]*\)", "", full_term).strip()
        paren_match = re.search(r"\(([^)]+)\)", full_term)
        abbrev = paren_match.group(1).strip() if paren_match else ""

        if full_term in haystack or (base_term and base_term in haystack) or (abbrev and abbrev in haystack):
            matched.append(ref.term)

    total = len(reference.reference_key_terms)
    pct = round((len(matched) / total) * 100.0, 2) if total > 0 else 0.0
    return pct, matched


def _build_automated_metrics(
    side: PromptComparisonSide,
    reference: HumanVerifiedReference,
) -> AutomatedMetrics:
    prose = _extract_prose_for_readability(side)
    reading_ease, fk_grade, word_count = compute_readability(prose)
    coverage_pct, matched_terms = compute_reference_term_coverage(side, reference)

    return AutomatedMetrics(
        structured_valid=side.structured_valid,
        five_line_compliant=side.five_line_compliant,
        summary_line_count=side.summary_line_count,
        examples_separated=side.examples_separated,
        reference_term_coverage_pct=coverage_pct,
        matched_reference_terms=matched_terms,
        flesch_reading_ease=reading_ease,
        flesch_kincaid_grade=fk_grade,
        output_word_count=word_count,
        latency_ms=side.latency_ms,
    )


def _compute_aggregate(
    strategy: EvaluatedStrategy,
    outputs: list[EvaluatedPromptOutput],
) -> StrategyAggregateStats:
    total = len(outputs)
    structured_pct = round(sum(1 for o in outputs if o.automated_metrics.structured_valid) / total * 100.0, 2)
    five_line_pct = round(sum(1 for o in outputs if o.automated_metrics.five_line_compliant) / total * 100.0, 2)
    examples_pct = round(sum(1 for o in outputs if o.automated_metrics.examples_separated) / total * 100.0, 2)
    avg_cov = round(sum(o.automated_metrics.reference_term_coverage_pct for o in outputs) / total, 2)
    avg_ease = round(sum(o.automated_metrics.flesch_reading_ease for o in outputs) / total, 2)
    avg_lat = round(sum(o.automated_metrics.latency_ms for o in outputs) / total, 2)

    reviewed = [o.human_review for o in outputs if o.human_review.review_status == "reviewed"]
    reviewed_count = len(reviewed)

    def _avg(field: str) -> float | None:
        values = [getattr(r, field) for r in reviewed if getattr(r, field) is not None]
        if not values:
            return None
        return round(sum(values) / len(values), 2)

    return StrategyAggregateStats(
        strategy=strategy,
        total_subjects=total,
        structured_valid_rate_pct=structured_pct,
        five_line_compliance_rate_pct=five_line_pct,
        examples_separated_rate_pct=examples_pct,
        avg_reference_term_coverage_pct=avg_cov,
        avg_flesch_reading_ease=avg_ease,
        avg_latency_ms=avg_lat,
        reviewed_count=reviewed_count,
        avg_human_accuracy=_avg("accuracy_score"),
        avg_human_relevance=_avg("relevance_score"),
        avg_human_completeness=_avg("completeness_score"),
        avg_human_readability=_avg("readability_score"),
        avg_human_hallucination_rate_pct=_avg("hallucination_rate_pct"),
    )


class EvaluationStore:
    """JSON file store for reproducible evaluation runs and human rubric reviews."""

    def __init__(self, file_path: Path = DEFAULT_RUNS_PATH) -> None:
        self._file_path = file_path

    def list_runs(self) -> list[EvaluationRun]:
        if not self._file_path.exists():
            return []
        try:
            raw = json.loads(self._file_path.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError):
            return []
        if not isinstance(raw, list):
            return []
        return [EvaluationRun.model_validate(item) for item in raw]

    def _write_runs(self, runs: list[EvaluationRun]) -> None:
        self._file_path.parent.mkdir(parents=True, exist_ok=True)
        serialized = [r.model_dump(mode="json") for r in runs]
        self._file_path.write_text(json.dumps(serialized, indent=2), encoding="utf-8")

    def save_run(self, run: EvaluationRun) -> None:
        runs = [r for r in self.list_runs() if r.run_id != run.run_id]
        runs.insert(0, run)
        self._write_runs(runs[:20])

    def get_run(self, run_id: str) -> EvaluationRun:
        for run in self.list_runs():
            if run.run_id == run_id:
                return run
        raise NoteWiseError(
            "EVALUATION_RUN_NOT_FOUND",
            f"Evaluation run '{run_id}' was not found.",
            status_code=404,
        )


def get_evaluation_store() -> EvaluationStore:
    """FastAPI dependency returning the JSON-backed evaluation store."""
    return EvaluationStore()


def execute_evaluation_run(
    ai_client: AIModelClient,
    request: EvaluationRunRequest,
    settings: Settings,
    store: EvaluationStore,
    subjects_path: Path = SUBJECTS_PATH,
) -> EvaluationRun:
    """Run Basic vs. CLEAR on identical subject lecture notes and compute programmatic metrics."""
    all_subjects = load_evaluation_subjects(subjects_path)
    subject_map = {s.id: s for s in all_subjects}

    if request.subject_ids:
        unknown = [sid for sid in request.subject_ids if sid not in subject_map]
        if unknown:
            raise InvalidInputError(
                "UNKNOWN_SUBJECT_ID",
                f"Unknown evaluation subject ID(s): {', '.join(unknown)}",
                details={"available_subject_ids": list(subject_map.keys())},
            )
        selected_subjects = [subject_map[sid] for sid in request.subject_ids]
    else:
        selected_subjects = all_subjects

    results: list[SubjectEvaluationResult] = []
    for subj in selected_subjects:
        comparison = compare_basic_vs_clear(
            ai_client=ai_client,
            text=subj.source_notes,
            difficulty=request.difficulty,
            settings=settings,
        )

        basic_output = EvaluatedPromptOutput(
            strategy="basic",
            raw_output=comparison.basic.raw_output,
            parsed_study_pack=comparison.basic.parsed_study_pack,
            validation_errors=comparison.basic.validation_errors,
            automated_metrics=_build_automated_metrics(
                comparison.basic, subj.human_verified_reference
            ),
            human_review=HumanReviewRecord(review_status="pending_human_review"),
        )
        clear_output = EvaluatedPromptOutput(
            strategy="clear",
            raw_output=comparison.optimized_clear.raw_output,
            parsed_study_pack=comparison.optimized_clear.parsed_study_pack,
            validation_errors=comparison.optimized_clear.validation_errors,
            automated_metrics=_build_automated_metrics(
                comparison.optimized_clear, subj.human_verified_reference
            ),
            human_review=HumanReviewRecord(review_status="pending_human_review"),
        )
        results.append(
            SubjectEvaluationResult(
                subject_id=subj.id,
                subject=subj.subject,
                topic=subj.topic,
                basic=basic_output,
                clear=clear_output,
            )
        )

    run = EvaluationRun(
        run_id=f"eval_{uuid4().hex[:10]}",
        created_at=datetime.now(timezone.utc).isoformat(),
        difficulty=request.difficulty,
        subject_ids=[s.id for s in selected_subjects],
        results=results,
        basic_aggregate=_compute_aggregate("basic", [r.basic for r in results]),
        clear_aggregate=_compute_aggregate("clear", [r.clear for r in results]),
    )
    store.save_run(run)
    return run


def submit_human_review(
    run_id: str,
    review: HumanReviewSubmitRequest,
    store: EvaluationStore,
) -> EvaluationRun:
    """Attach human-reviewed rubric scores and manual hallucination audit to an evaluation run."""
    run = store.get_run(run_id)
    target_result = next((r for r in run.results if r.subject_id == review.subject_id), None)
    if target_result is None:
        raise InvalidInputError(
            "SUBJECT_NOT_IN_RUN",
            f"Subject '{review.subject_id}' was not part of evaluation run '{run_id}'.",
        )

    hallucination_pct = round(
        (review.unsupported_claims_count / review.total_claims_audited) * 100.0,
        2,
    )
    record = HumanReviewRecord(
        review_status="reviewed",
        reviewer_name=review.reviewer_name.strip(),
        reviewed_at=datetime.now(timezone.utc).isoformat(),
        accuracy_score=review.accuracy_score,
        relevance_score=review.relevance_score,
        completeness_score=review.completeness_score,
        readability_score=review.readability_score,
        total_claims_audited=review.total_claims_audited,
        unsupported_claims_count=review.unsupported_claims_count,
        hallucination_rate_pct=hallucination_pct,
        audit_notes=review.audit_notes.strip() if review.audit_notes else None,
    )

    if review.strategy == "basic":
        target_result.basic.human_review = record
    else:
        target_result.clear.human_review = record

    run.basic_aggregate = _compute_aggregate("basic", [r.basic for r in run.results])
    run.clear_aggregate = _compute_aggregate("clear", [r.clear for r in run.results])
    store.save_run(run)
    return run
