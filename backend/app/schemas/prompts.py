"""Schemas for Prompt Engineering strategies and Basic-vs-Optimized comparison."""

from pydantic import BaseModel, Field

from app.schemas.study_pack import DifficultyLevel, PromptStrategyId, StudyPackOutput


class ClearBreakdown(BaseModel):
    """Explicit breakdown of the five CLEAR framework dimensions."""

    context: str
    length_and_format: str
    examples: str
    audience_and_tone: str
    rules_and_guardrails: str


class PromptStrategyInfo(BaseModel):
    """Metadata describing an implemented prompt engineering strategy."""

    id: PromptStrategyId
    name: str
    description: str
    uses_structured_schema: bool
    techniques_applied: list[str]
    clear_breakdown: ClearBreakdown | None = None
    sample_prompt_preview: str


class PromptComparisonRequest(BaseModel):
    """Request payload to compare Basic vs. CLEAR prompts on identical lecture notes."""

    text: str = Field(..., min_length=1)
    difficulty: DifficultyLevel = "intermediate"


class PromptRunRequest(BaseModel):
    """Request payload to test any single prompt strategy in the Prompt Lab."""

    text: str = Field(..., min_length=1)
    difficulty: DifficultyLevel = "intermediate"
    strategy: PromptStrategyId = "clear"


class PromptRunResponse(BaseModel):
    """Single-strategy execution result with prompt preview and structural compliance checks."""

    difficulty: DifficultyLevel
    input_word_count: int
    input_char_count: int
    is_input_sufficient: bool
    insufficiency_reason: str | None = None
    result: PromptComparisonSide


class PromptComparisonSide(BaseModel):
    """Measured output and structural compliance for one prompt strategy."""

    strategy: PromptStrategyId
    prompt_used: str
    raw_output: str
    parsed_study_pack: StudyPackOutput | None = None
    structured_valid: bool
    five_line_compliant: bool
    summary_line_count: int = Field(..., ge=0)
    concept_count: int = Field(..., ge=0)
    key_term_count: int = Field(..., ge=0)
    flashcard_count: int = Field(..., ge=0)
    examples_separated: bool
    validation_errors: list[str] = Field(default_factory=list)
    latency_ms: float = Field(..., ge=0.0)


class ComparisonDelta(BaseModel):
    """Objective structural comparison between Basic and CLEAR outputs."""

    structured_schema_gain: bool
    five_line_compliance_gain: bool
    examples_separation_gain: bool
    notes: list[str]


class PromptComparisonResponse(BaseModel):
    """Side-by-side Basic vs. CLEAR comparison generated from identical source input."""

    difficulty: DifficultyLevel
    input_word_count: int
    input_char_count: int
    is_input_sufficient: bool
    insufficiency_reason: str | None = None
    basic: PromptComparisonSide
    optimized_clear: PromptComparisonSide
    comparison_summary: ComparisonDelta
