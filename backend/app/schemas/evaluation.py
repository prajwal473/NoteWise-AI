"""Schemas for reproducible 3-subject evaluation, automated checks, and human review."""

from typing import Literal
from pydantic import BaseModel, Field, model_validator

from app.schemas.study_pack import DifficultyLevel, StudyPackOutput

ReviewStatus = Literal["pending_human_review", "reviewed"]
EvaluatedStrategy = Literal["basic", "clear"]


class RubricCriterion(BaseModel):
    """Definition of one evaluation dimension and whether it is automated or human-reviewed."""

    metric: str
    scale: str
    measurement_type: Literal["automated_programmatic", "human_reviewed"]
    description: str


class ReferenceKeyTerm(BaseModel):
    """Human-verified key term and reference definition."""

    term: str
    reference_definition: str


class HumanVerifiedReference(BaseModel):
    """Human-verified reference answer set for one academic subject."""

    verified_by: str
    reference_summary_points: list[str] = Field(..., min_length=5, max_length=5)
    reference_key_terms: list[ReferenceKeyTerm] = Field(..., min_length=1)
    core_concepts: list[str] = Field(..., min_length=1)


class EvaluationSubject(BaseModel):
    """Subject dataset entry containing source lecture notes and human-verified reference answers."""

    id: str
    subject: str
    topic: str
    source_notes: str
    human_verified_reference: HumanVerifiedReference


class AutomatedMetrics(BaseModel):
    """Deterministic metrics computed programmatically (never presented as human accuracy)."""

    structured_valid: bool
    five_line_compliant: bool
    summary_line_count: int = Field(..., ge=0)
    examples_separated: bool
    reference_term_coverage_pct: float = Field(..., ge=0.0, le=100.0)
    matched_reference_terms: list[str] = Field(default_factory=list)
    flesch_reading_ease: float
    flesch_kincaid_grade: float
    output_word_count: int = Field(..., ge=0)
    latency_ms: float = Field(..., ge=0.0)


class HumanReviewRecord(BaseModel):
    """Human-scored rubric ratings and manual hallucination audit results."""

    review_status: ReviewStatus = "pending_human_review"
    reviewer_name: str | None = None
    reviewed_at: str | None = None
    accuracy_score: int | None = Field(default=None, ge=1, le=5)
    relevance_score: int | None = Field(default=None, ge=1, le=5)
    completeness_score: int | None = Field(default=None, ge=1, le=5)
    readability_score: int | None = Field(default=None, ge=1, le=5)
    total_claims_audited: int | None = Field(default=None, ge=1)
    unsupported_claims_count: int | None = Field(default=None, ge=0)
    hallucination_rate_pct: float | None = Field(default=None, ge=0.0, le=100.0)
    audit_notes: str | None = None


class EvaluatedPromptOutput(BaseModel):
    """One strategy output inside a subject evaluation with automated checks and human review."""

    strategy: EvaluatedStrategy
    raw_output: str
    parsed_study_pack: StudyPackOutput | None = None
    validation_errors: list[str] = Field(default_factory=list)
    automated_metrics: AutomatedMetrics
    human_review: HumanReviewRecord = Field(default_factory=HumanReviewRecord)


class SubjectEvaluationResult(BaseModel):
    """Identical-input Basic vs. CLEAR evaluation result for one subject."""

    subject_id: str
    subject: str
    topic: str
    basic: EvaluatedPromptOutput
    clear: EvaluatedPromptOutput


class StrategyAggregateStats(BaseModel):
    """Aggregate automated and human-reviewed metrics across subjects in a run."""

    strategy: EvaluatedStrategy
    total_subjects: int = Field(..., ge=1)
    structured_valid_rate_pct: float = Field(..., ge=0.0, le=100.0)
    five_line_compliance_rate_pct: float = Field(..., ge=0.0, le=100.0)
    examples_separated_rate_pct: float = Field(..., ge=0.0, le=100.0)
    avg_reference_term_coverage_pct: float = Field(..., ge=0.0, le=100.0)
    avg_flesch_reading_ease: float
    avg_latency_ms: float = Field(..., ge=0.0)
    reviewed_count: int = Field(..., ge=0)
    avg_human_accuracy: float | None = None
    avg_human_relevance: float | None = None
    avg_human_completeness: float | None = None
    avg_human_readability: float | None = None
    avg_human_hallucination_rate_pct: float | None = None


class EvaluationRun(BaseModel):
    """Persisted reproducible evaluation run across 1 to 3 subjects."""

    run_id: str
    created_at: str
    difficulty: DifficultyLevel
    subject_ids: list[str]
    results: list[SubjectEvaluationResult]
    basic_aggregate: StrategyAggregateStats
    clear_aggregate: StrategyAggregateStats


class EvaluationRunRequest(BaseModel):
    """Request payload to run Basic vs. CLEAR evaluation on identical subject inputs."""

    difficulty: DifficultyLevel = "intermediate"
    subject_ids: list[str] | None = None


class HumanReviewSubmitRequest(BaseModel):
    """Human reviewer rubric submission for one strategy output of a subject."""

    subject_id: str = Field(..., min_length=1)
    strategy: EvaluatedStrategy
    reviewer_name: str = Field(..., min_length=2, max_length=100)
    accuracy_score: int = Field(..., ge=1, le=5)
    relevance_score: int = Field(..., ge=1, le=5)
    completeness_score: int = Field(..., ge=1, le=5)
    readability_score: int = Field(..., ge=1, le=5)
    total_claims_audited: int = Field(..., ge=1, le=500)
    unsupported_claims_count: int = Field(..., ge=0, le=500)
    audit_notes: str | None = Field(default=None, max_length=1000)

    @model_validator(mode="after")
    def _check_unsupported_le_total(self) -> "HumanReviewSubmitRequest":
        if self.unsupported_claims_count > self.total_claims_audited:
            raise ValueError("unsupported_claims_count cannot exceed total_claims_audited.")
        return self


class EvaluationCatalogResponse(BaseModel):
    """Subjects, human-verified reference answers, and evaluation rubric definitions."""

    subjects: list[EvaluationSubject]
    rubric: list[RubricCriterion]
