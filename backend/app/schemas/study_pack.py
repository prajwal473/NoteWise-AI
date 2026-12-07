"""Strict Pydantic schemas for AI-generated study material."""

import html
import re
from typing import Literal
from pydantic import BaseModel, Field, field_validator

DifficultyLevel = Literal["beginner", "intermediate", "advanced"]
PromptStrategyId = Literal["basic", "role", "few_shot", "structured", "clear"]

_EXPLICIT_LIST_PREFIX_RE = re.compile(
    r"^(?:line\s*\d+\s*[:)\-]\s*|\d+\s*[.):\-]\s*|[-*•]+\s+)",
    re.IGNORECASE,
)


def clean_model_text(value: str) -> str:
    """Decode accidental HTML entities (e.g., &#x20;) and normalize spacing."""
    decoded = value
    for _ in range(2):
        unescaped = html.unescape(decoded)
        if unescaped == decoded:
            break
        decoded = unescaped
    return decoded.replace("\xa0", " ").strip()


def validate_exact_five_lines(lines: list[str]) -> list[str]:
    """Validate and normalize a summary to exactly five non-empty single lines without duplicate numbering."""
    if len(lines) != 5:
        raise ValueError(f"five_line_summary must contain exactly 5 lines, got {len(lines)}.")

    cleaned_lines: list[str] = []
    for idx, line in enumerate(lines, start=1):
        single_line = clean_model_text(" ".join(line.splitlines()))
        candidate = _EXPLICIT_LIST_PREFIX_RE.sub("", single_line).strip()
        if candidate:
            single_line = candidate
        # Also strip bare index prefix like "1 TCP operates..." when it matches line position 1..5.
        bare_idx_match = re.match(rf"^{idx}\s+(?=[A-Za-z(\"'`])", single_line)
        if bare_idx_match:
            remainder = single_line[bare_idx_match.end() :].strip()
            if remainder:
                single_line = remainder
        if not single_line:
            raise ValueError(f"Line {idx} of five_line_summary must not be empty.")
        cleaned_lines.append(single_line)
    return cleaned_lines


class SimplifiedConcept(BaseModel):
    """A single simplified concept block separating source explanation from illustrative examples."""

    heading: str = Field(..., min_length=2, max_length=150)
    source_explanation: str = Field(
        ...,
        min_length=10,
        description="Explanation strictly grounded in the provided lecture notes.",
    )
    illustrative_example: str | None = Field(
        default=None,
        description="Optional illustrative example or analogy clearly separated from source facts.",
    )
    preserved_terms: list[str] = Field(
        default_factory=list,
        description="Important technical terms preserved verbatim from the lecture notes.",
    )

    @field_validator("heading", "source_explanation")
    @classmethod
    def _strip_required_text(cls, value: str) -> str:
        cleaned = clean_model_text(value)
        if not cleaned:
            raise ValueError("Field must not be blank.")
        return cleaned

    @field_validator("illustrative_example")
    @classmethod
    def _normalize_optional_example(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = clean_model_text(value)
        return cleaned or None

    @field_validator("preserved_terms")
    @classmethod
    def _clean_preserved_terms(cls, terms: list[str]) -> list[str]:
        cleaned: list[str] = []
        seen: set[str] = set()
        for raw_term in terms:
            item = " ".join(clean_model_text(raw_term).split())
            if item and item.lower() not in seen:
                seen.add(item.lower())
                cleaned.append(item)
        return cleaned


class KeyTerm(BaseModel):
    """An essential term extracted from the lecture notes with a grounded definition."""

    term: str = Field(..., min_length=1, max_length=120)
    definition: str = Field(..., min_length=5)
    source_context: str | None = Field(
        default=None,
        description="Brief note on how the term is used in the source lecture.",
    )

    @field_validator("term", "definition")
    @classmethod
    def _strip_required_fields(cls, value: str) -> str:
        cleaned = clean_model_text(value)
        if not cleaned:
            raise ValueError("Term and definition must not be blank.")
        return cleaned

    @field_validator("source_context")
    @classmethod
    def _clean_optional_context(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = clean_model_text(value)
        return cleaned or None


class Flashcard(BaseModel):
    """A question-and-answer study flashcard derived from the lecture notes."""

    question: str = Field(..., min_length=5)
    answer: str = Field(..., min_length=2)
    topic: str | None = Field(default=None)

    @field_validator("question", "answer")
    @classmethod
    def _strip_qa(cls, value: str) -> str:
        cleaned = clean_model_text(value)
        if not cleaned:
            raise ValueError("Flashcard question and answer must not be blank.")
        return cleaned

    @field_validator("topic")
    @classmethod
    def _clean_optional_topic(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = clean_model_text(value)
        return cleaned or None


class StudyPackOutput(BaseModel):
    """Complete, strictly validated study material generated from lecture notes."""

    is_source_sufficient: bool = Field(
        default=True,
        description="False when the source lecture notes lack enough detail for full coverage.",
    )
    source_gaps: list[str] = Field(
        default_factory=list,
        description="Explicit gaps or missing context noted without inventing facts.",
    )
    simplified_notes: list[SimplifiedConcept] = Field(..., min_length=1)
    key_terms: list[KeyTerm] = Field(..., min_length=1)
    flashcards: list[Flashcard] = Field(..., min_length=1)
    five_line_summary: list[str] = Field(
        ...,
        min_length=5,
        max_length=5,
        description="Accurate summary in exactly five concise single-line statements.",
    )

    @field_validator("five_line_summary")
    @classmethod
    def _validate_exact_five_lines(cls, lines: list[str]) -> list[str]:
        return validate_exact_five_lines(lines)
