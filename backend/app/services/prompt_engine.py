"""Prompt execution, strict schema parsing, and Basic-vs-CLEAR comparison service."""

import json
import re
from time import perf_counter
from pydantic import ValidationError

from app.core.config import Settings
from app.core.errors import AIInvalidResponseError, InvalidInputError
from app.prompts.base import PromptBundle
from app.prompts.registry import build_prompt
from app.schemas.prompts import (
    ComparisonDelta,
    PromptComparisonResponse,
    PromptComparisonSide,
    PromptRunResponse,
)
from app.schemas.study_pack import DifficultyLevel, PromptStrategyId, StudyPackOutput
from app.services.document_parser import evaluate_sufficiency, normalize_text
from app.services.gemini_client import AIModelClient

_CODE_FENCE_RE = re.compile(r"^```(?:json)?\s*\n?(.*?)\n?```$", re.DOTALL | re.IGNORECASE)


def strip_markdown_fences(raw_text: str) -> str:
    """Remove optional ```json ... ``` wrappers and extract JSON object if surrounded by prose."""
    cleaned = raw_text.strip()
    match = _CODE_FENCE_RE.match(cleaned)
    if match:
        return match.group(1).strip()

    # If the model wrapped JSON in ```json fences or brief preamble/postscript text, extract {...}.
    fenced_inner = re.search(r"```(?:json)?\s*\n?(.*?)\n?```", cleaned, re.DOTALL | re.IGNORECASE)
    if fenced_inner:
        return fenced_inner.group(1).strip()

    if not cleaned.startswith("{"):
        first_brace = cleaned.find("{")
        last_brace = cleaned.rfind("}")
        if first_brace != -1 and last_brace > first_brace:
            return cleaned[first_brace : last_brace + 1].strip()

    return cleaned


def parse_study_pack_json(raw_text: str) -> StudyPackOutput:
    """Parse and strictly validate model output against StudyPackOutput."""
    cleaned = strip_markdown_fences(raw_text)
    try:
        payload = json.loads(cleaned)
    except json.JSONDecodeError as exc:
        raise AIInvalidResponseError(
            "Model output was not valid JSON.",
            details={"reason": str(exc)},
        ) from exc

    try:
        return StudyPackOutput.model_validate(payload)
    except ValidationError as exc:
        field_summary = "; ".join(
            f"{'.'.join(str(part) for part in err.get('loc', []))}: {err.get('msg', 'invalid')}"
            for err in exc.errors()[:3]
        )
        raise AIInvalidResponseError(
            f"Model output failed study-pack validation ({field_summary}). Please retry.",
            details={"validation_errors": exc.errors()},
        ) from exc


def generate_with_strategy(
    ai_client: AIModelClient,
    strategy: PromptStrategyId,
    text: str,
    difficulty: DifficultyLevel,
) -> tuple[PromptBundle, str, StudyPackOutput]:
    """Render a prompt strategy, call the AI client, and enforce StudyPackOutput validation."""
    bundle = build_prompt(strategy, text, difficulty)
    raw_output = ai_client.generate(
        prompt=bundle.user_prompt,
        system_instruction=bundle.system_instruction,
        temperature=bundle.temperature,
        response_schema=StudyPackOutput if bundle.uses_structured_schema else None,
    )
    study_pack = parse_study_pack_json(raw_output)
    return bundle, raw_output, study_pack


def _format_prompt_preview(bundle: PromptBundle) -> str:
    if bundle.system_instruction:
        return f"[SYSTEM]\n{bundle.system_instruction}\n\n[USER]\n{bundle.user_prompt}"
    return bundle.user_prompt


def _estimate_unstructured_summary_lines(raw_text: str) -> int:
    """Heuristically count summary lines in free-form baseline output."""
    lines = [line.strip() for line in raw_text.splitlines() if line.strip()]
    summary_idx = next(
        (idx for idx, line in enumerate(lines) if "summary" in line.lower()),
        None,
    )
    if summary_idx is not None:
        return len(lines[summary_idx + 1 :])
    return len(lines)


def _evaluate_side(
    strategy: PromptStrategyId,
    bundle: PromptBundle,
    raw_output: str,
    latency_ms: float,
    strict: bool,
) -> PromptComparisonSide:
    """Validate and summarize structural metrics for one comparison side."""
    prompt_used = _format_prompt_preview(bundle)

    try:
        parsed = parse_study_pack_json(raw_output)
        examples_separated = all(
            c.source_explanation.strip() != (c.illustrative_example or "").strip()
            for c in parsed.simplified_notes
        )
        return PromptComparisonSide(
            strategy=strategy,
            prompt_used=prompt_used,
            raw_output=raw_output,
            parsed_study_pack=parsed,
            structured_valid=True,
            five_line_compliant=len(parsed.five_line_summary) == 5,
            summary_line_count=len(parsed.five_line_summary),
            concept_count=len(parsed.simplified_notes),
            key_term_count=len(parsed.key_terms),
            flashcard_count=len(parsed.flashcards),
            examples_separated=examples_separated,
            validation_errors=[],
            latency_ms=round(latency_ms, 2),
        )
    except AIInvalidResponseError as exc:
        if strict:
            raise
        error_msgs = [exc.message]
        if "validation_errors" in exc.details:
            error_msgs.extend(
                str(err.get("msg", err)) for err in exc.details["validation_errors"][:5]
            )
        estimated_lines = _estimate_unstructured_summary_lines(raw_output)
        return PromptComparisonSide(
            strategy=strategy,
            prompt_used=prompt_used,
            raw_output=raw_output,
            parsed_study_pack=None,
            structured_valid=False,
            five_line_compliant=False,
            summary_line_count=estimated_lines,
            concept_count=0,
            key_term_count=0,
            flashcard_count=0,
            examples_separated=False,
            validation_errors=error_msgs,
            latency_ms=round(latency_ms, 2),
        )


def _prepare_prompt_input(text: str, settings: Settings) -> tuple[str, int, bool, str | None]:
    normalized = normalize_text(text)
    if not normalized:
        raise InvalidInputError("EMPTY_INPUT", "Lecture notes cannot be empty.")

    if len(normalized) > settings.max_input_chars:
        raise InvalidInputError(
            "INPUT_TOO_LONG",
            f"Input exceeds the maximum limit of {settings.max_input_chars:,} characters.",
        )

    is_sufficient, insufficiency_reason, _ = evaluate_sufficiency(normalized, settings)
    word_count = len(re.findall(r"\b\w+\b", normalized))
    return normalized, word_count, is_sufficient, insufficiency_reason


def _execute_strategy_side(
    ai_client: AIModelClient,
    strategy: PromptStrategyId,
    normalized_text: str,
    difficulty: DifficultyLevel,
    strict: bool,
) -> PromptComparisonSide:
    bundle = build_prompt(strategy, normalized_text, difficulty)
    t0 = perf_counter()
    raw_output = ai_client.generate(
        prompt=bundle.user_prompt,
        system_instruction=bundle.system_instruction,
        temperature=bundle.temperature,
        response_schema=StudyPackOutput if bundle.uses_structured_schema else None,
    )
    elapsed_ms = (perf_counter() - t0) * 1000.0
    return _evaluate_side(strategy, bundle, raw_output, elapsed_ms, strict=strict)


def run_single_strategy(
    ai_client: AIModelClient,
    strategy: PromptStrategyId,
    text: str,
    difficulty: DifficultyLevel,
    settings: Settings,
) -> PromptRunResponse:
    """Execute one prompt strategy in the Prompt Lab without rejecting unstructured baseline prose."""
    normalized, word_count, is_sufficient, insufficiency_reason = _prepare_prompt_input(
        text, settings
    )
    # Allow Basic (unstructured) output to return validation diagnostics rather than failing with 502.
    side = _execute_strategy_side(
        ai_client=ai_client,
        strategy=strategy,
        normalized_text=normalized,
        difficulty=difficulty,
        strict=strategy != "basic",
    )
    return PromptRunResponse(
        difficulty=difficulty,
        input_word_count=word_count,
        input_char_count=len(normalized),
        is_input_sufficient=is_sufficient,
        insufficiency_reason=insufficiency_reason,
        result=side,
    )


def compare_basic_vs_clear(
    ai_client: AIModelClient,
    text: str,
    difficulty: DifficultyLevel,
    settings: Settings,
) -> PromptComparisonResponse:
    """Run Basic and CLEAR strategies on identical lecture notes and compare structural fidelity."""
    normalized, word_count, is_sufficient, insufficiency_reason = _prepare_prompt_input(
        text, settings
    )

    basic_side = _execute_strategy_side(
        ai_client=ai_client,
        strategy="basic",
        normalized_text=normalized,
        difficulty=difficulty,
        strict=False,
    )
    clear_side = _execute_strategy_side(
        ai_client=ai_client,
        strategy="clear",
        normalized_text=normalized,
        difficulty=difficulty,
        strict=True,
    )

    notes: list[str] = []
    schema_gain = clear_side.structured_valid and not basic_side.structured_valid
    five_line_gain = clear_side.five_line_compliant and not basic_side.five_line_compliant
    examples_gain = clear_side.examples_separated and not basic_side.examples_separated

    if schema_gain:
        notes.append("CLEAR produced valid schema-compliant JSON while Basic failed schema validation.")
    if five_line_gain:
        notes.append(
            f"CLEAR enforced an exact 5-line summary (Basic produced {basic_side.summary_line_count} estimated lines)."
        )
    if examples_gain:
        notes.append("CLEAR cleanly separated source-grounded explanations from illustrative examples.")
    if not notes:
        notes.append("Both Basic and CLEAR produced valid schema-compliant outputs on this input.")

    return PromptComparisonResponse(
        difficulty=difficulty,
        input_word_count=word_count,
        input_char_count=len(normalized),
        is_input_sufficient=is_sufficient,
        insufficiency_reason=insufficiency_reason,
        basic=basic_side,
        optimized_clear=clear_side,
        comparison_summary=ComparisonDelta(
            structured_schema_gain=schema_gain,
            five_line_compliance_gain=five_line_gain,
            examples_separation_gain=examples_gain,
            notes=notes,
        ),
    )
