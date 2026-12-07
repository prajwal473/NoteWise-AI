"""Core study-pack generation and single-section regeneration service."""

import json
import re
from time import perf_counter
from pydantic import BaseModel, ValidationError

from app.core.config import Settings
from app.core.errors import AIInvalidResponseError, InvalidInputError
from app.prompts.base import DIFFICULTY_PROFILES, SOURCE_FIDELITY_GUARDRAIL
from app.schemas.study import (
    RegeneratedFiveLineSummary,
    RegeneratedFlashcards,
    RegeneratedKeyTerms,
    RegeneratedSimplifiedNotes,
    RegenerateSectionRequest,
    RegenerateSectionResponse,
    SectionName,
    StudyGenerateRequest,
    StudyGenerateResponse,
)
from app.schemas.study_pack import StudyPackOutput
from app.services.document_parser import evaluate_sufficiency, normalize_text
from app.services.gemini_client import AIModelClient
from app.services.prompt_engine import generate_with_strategy, strip_markdown_fences

_SECTION_SPECS: dict[SectionName, tuple[type[BaseModel], str]] = {
    "simplified_notes": (
        RegeneratedSimplifiedNotes,
        (
            "Regenerate ONLY `simplified_notes` as JSON `{ \"simplified_notes\": [...] }`.\n"
            "Each item must contain `heading`, `source_explanation` (strictly grounded in the notes), "
            "`illustrative_example` (optional, clearly labeled and separate from source facts, or null), "
            "and `preserved_terms` (exact technical terms from the notes)."
        ),
    ),
    "key_terms": (
        RegeneratedKeyTerms,
        (
            "Regenerate ONLY `key_terms` as JSON `{ \"key_terms\": [...] }`.\n"
            "Extract 3 to 10 essential technical terms from the notes with crisp, source-grounded "
            "`term`, `definition`, and optional `source_context`."
        ),
    ),
    "flashcards": (
        RegeneratedFlashcards,
        (
            "Regenerate ONLY `flashcards` as JSON `{ \"flashcards\": [...] }`.\n"
            "Create 3 to 8 question-and-answer flashcards testing concepts explicitly covered in the notes."
        ),
    ),
    "five_line_summary": (
        RegeneratedFiveLineSummary,
        (
            "Regenerate ONLY `five_line_summary` as JSON `{ \"five_line_summary\": [line1, line2, line3, line4, line5] }`.\n"
            "It MUST contain EXACTLY 5 non-empty single-line sentences summarizing the notes accurately."
        ),
    ),
}


def _validate_and_prepare_source(text: str, settings: Settings) -> tuple[str, int]:
    """Normalize text and reject empty, oversized, or insufficient source material."""
    normalized = normalize_text(text)
    if not normalized:
        raise InvalidInputError(
            "EMPTY_INPUT",
            "Lecture notes cannot be empty. Paste notes or upload a PDF/TXT file.",
        )

    if len(normalized) > settings.max_input_chars:
        raise InvalidInputError(
            "INPUT_TOO_LONG",
            f"Input exceeds the maximum limit of {settings.max_input_chars:,} characters.",
            details={"max_input_chars": settings.max_input_chars, "char_count": len(normalized)},
        )

    word_count = len(re.findall(r"\b\w+\b", normalized))
    is_sufficient, insufficiency_reason, _ = evaluate_sufficiency(normalized, settings)
    if not is_sufficient:
        raise InvalidInputError(
            "INSUFFICIENT_SOURCE_MATERIAL",
            insufficiency_reason
            or "The provided lecture notes do not contain enough detail to generate reliable study material.",
            details={
                "word_count": word_count,
                "char_count": len(normalized),
                "min_input_words": settings.min_input_words,
                "min_input_chars": settings.min_input_chars,
            },
        )

    return normalized, word_count


def _build_fidelity_notes(study_pack: StudyPackOutput) -> list[str]:
    notes = [
        "Source explanations, key terms, flashcards, and the 5-line summary are grounded strictly in your lecture notes.",
        "Any illustrative examples are displayed separately from source-supported explanations.",
    ]
    for gap in study_pack.source_gaps:
        notes.append(f"Source gap noted: {gap}")
    return notes


def generate_study_pack(
    ai_client: AIModelClient,
    request: StudyGenerateRequest,
    settings: Settings,
) -> StudyGenerateResponse:
    """Generate a full, source-grounded study pack for the requested difficulty level."""
    normalized, word_count = _validate_and_prepare_source(request.text, settings)

    t0 = perf_counter()
    _, _, study_pack = generate_with_strategy(
        ai_client=ai_client,
        strategy=request.prompt_strategy,
        text=normalized,
        difficulty=request.difficulty,
    )
    latency_ms = (perf_counter() - t0) * 1000.0

    if not study_pack.is_source_sufficient:
        gap_summary = "; ".join(study_pack.source_gaps) if study_pack.source_gaps else (
            "The supplied text lacks enough conceptual detail to simplify reliably without inventing facts."
        )
        raise InvalidInputError(
            "INSUFFICIENT_SOURCE_MATERIAL",
            gap_summary,
            details={"source_gaps": study_pack.source_gaps},
        )

    clean_title = request.title.strip() if request.title else None
    return StudyGenerateResponse(
        title=clean_title or None,
        difficulty=request.difficulty,
        prompt_strategy=request.prompt_strategy,
        input_word_count=word_count,
        input_char_count=len(normalized),
        study_pack=study_pack,
        source_fidelity_notes=_build_fidelity_notes(study_pack),
        latency_ms=round(latency_ms, 2),
    )


def _build_section_prompt(
    request: RegenerateSectionRequest,
    normalized_text: str,
    section_instructions: str,
) -> tuple[str, str]:
    profile = DIFFICULTY_PROFILES[request.difficulty]
    system_instruction = (
        "You are NoteWise AI's Academic Instructional Designer regenerating ONE study section.\n"
        f"Target Difficulty ({request.difficulty.upper()}): {profile['audience']}.\n"
        f"Style Guidance: {profile['style']}\n"
        f"Prompt Strategy Alignment: {request.prompt_strategy}.\n\n"
        f"{SOURCE_FIDELITY_GUARDRAIL}"
    )

    context_parts: list[str] = [section_instructions]
    if request.existing_study_pack is not None:
        existing_headings = [c.heading for c in request.existing_study_pack.simplified_notes]
        existing_terms = [t.term for t in request.existing_study_pack.key_terms]
        context_parts.append(
            "EXISTING STUDY PACK CONTEXT (for consistency only; still obey source notes):\n"
            f"- Concept headings: {', '.join(existing_headings)}\n"
            f"- Key terms: {', '.join(existing_terms)}"
        )

    if request.feedback_instruction and request.feedback_instruction.strip():
        context_parts.append(
            "USER REFINEMENT PREFERENCE (apply ONLY if fully supported by the source notes):\n"
            f"{request.feedback_instruction.strip()}"
        )

    context_parts.append(f"Lecture Notes:\n{normalized_text}")
    return system_instruction, "\n\n".join(context_parts)


def _parse_section_json(raw_output: str, schema_cls: type[BaseModel]) -> BaseModel:
    cleaned = strip_markdown_fences(raw_output)
    try:
        payload = json.loads(cleaned)
    except json.JSONDecodeError as exc:
        raise AIInvalidResponseError(
            "Model output for section regeneration was not valid JSON.",
            details={"reason": str(exc)},
        ) from exc

    try:
        return schema_cls.model_validate(payload)
    except ValidationError as exc:
        field_summary = "; ".join(
            f"{'.'.join(str(part) for part in err.get('loc', []))}: {err.get('msg', 'invalid')}"
            for err in exc.errors()[:3]
        )
        raise AIInvalidResponseError(
            f"Regenerated section output failed validation ({field_summary}). Please retry.",
            details={"validation_errors": exc.errors()},
        ) from exc


def regenerate_study_section(
    ai_client: AIModelClient,
    request: RegenerateSectionRequest,
    settings: Settings,
) -> RegenerateSectionResponse:
    """Regenerate a single section of a study pack without regenerating all sections."""
    normalized, _ = _validate_and_prepare_source(request.text, settings)
    schema_cls, section_instructions = _SECTION_SPECS[request.section]
    system_instruction, user_prompt = _build_section_prompt(
        request=request,
        normalized_text=normalized,
        section_instructions=section_instructions,
    )

    t0 = perf_counter()
    raw_output = ai_client.generate(
        prompt=user_prompt,
        system_instruction=system_instruction,
        temperature=0.25,
        response_schema=schema_cls,
    )
    latency_ms = (perf_counter() - t0) * 1000.0

    parsed = _parse_section_json(raw_output, schema_cls)

    return RegenerateSectionResponse(
        section=request.section,
        difficulty=request.difficulty,
        prompt_strategy=request.prompt_strategy,
        simplified_notes=getattr(parsed, "simplified_notes", None),
        key_terms=getattr(parsed, "key_terms", None),
        flashcards=getattr(parsed, "flashcards", None),
        five_line_summary=getattr(parsed, "five_line_summary", None),
        latency_ms=round(latency_ms, 2),
    )
