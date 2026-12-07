"""Request and response schemas for study pack generation and section regeneration."""

from typing import Literal
from pydantic import BaseModel, Field, field_validator

from app.schemas.study_pack import (
    DifficultyLevel,
    Flashcard,
    KeyTerm,
    PromptStrategyId,
    SimplifiedConcept,
    StudyPackOutput,
    validate_exact_five_lines,
)

SectionName = Literal["simplified_notes", "key_terms", "flashcards", "five_line_summary"]


class StudyGenerateRequest(BaseModel):
    """Input payload for full study pack generation."""

    text: str = Field(..., min_length=1)
    difficulty: DifficultyLevel = "intermediate"
    prompt_strategy: PromptStrategyId = "clear"
    title: str | None = Field(default=None, max_length=160)


class StudyGenerateResponse(BaseModel):
    """Complete study pack response with input stats and source-fidelity metadata."""

    title: str | None = None
    difficulty: DifficultyLevel
    prompt_strategy: PromptStrategyId
    input_word_count: int = Field(..., ge=1)
    input_char_count: int = Field(..., ge=1)
    study_pack: StudyPackOutput
    source_fidelity_notes: list[str] = Field(default_factory=list)
    latency_ms: float = Field(..., ge=0.0)


class RegeneratedSimplifiedNotes(BaseModel):
    """Schema for regenerating only simplified_notes."""

    simplified_notes: list[SimplifiedConcept] = Field(..., min_length=1)


class RegeneratedKeyTerms(BaseModel):
    """Schema for regenerating only key_terms."""

    key_terms: list[KeyTerm] = Field(..., min_length=1)


class RegeneratedFlashcards(BaseModel):
    """Schema for regenerating only flashcards."""

    flashcards: list[Flashcard] = Field(..., min_length=1)


class RegeneratedFiveLineSummary(BaseModel):
    """Schema for regenerating only five_line_summary with exact 5-line enforcement."""

    five_line_summary: list[str] = Field(..., min_length=5, max_length=5)

    @field_validator("five_line_summary")
    @classmethod
    def _validate_five_lines(cls, lines: list[str]) -> list[str]:
        return validate_exact_five_lines(lines)


class RegenerateSectionRequest(BaseModel):
    """Input payload for regenerating a single study-pack section."""

    text: str = Field(..., min_length=1)
    difficulty: DifficultyLevel = "intermediate"
    section: SectionName
    prompt_strategy: PromptStrategyId = "clear"
    existing_study_pack: StudyPackOutput | None = None
    feedback_instruction: str | None = Field(default=None, max_length=300)


class RegenerateSectionResponse(BaseModel):
    """Response payload containing only the regenerated section."""

    section: SectionName
    difficulty: DifficultyLevel
    prompt_strategy: PromptStrategyId
    simplified_notes: list[SimplifiedConcept] | None = None
    key_terms: list[KeyTerm] | None = None
    flashcards: list[Flashcard] | None = None
    five_line_summary: list[str] | None = None
    latency_ms: float = Field(..., ge=0.0)
