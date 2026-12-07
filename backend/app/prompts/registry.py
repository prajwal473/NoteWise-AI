"""Registry of all five prompt engineering strategies for generation and inspection."""

from collections.abc import Callable

from app.prompts.base import PromptBundle
from app.prompts.basic_prompt import build_basic_prompt
from app.prompts.clear_prompt import CLEAR_BREAKDOWN, build_clear_prompt
from app.prompts.few_shot_prompt import build_few_shot_prompt
from app.prompts.role_prompt import build_role_prompt
from app.prompts.structured_prompt import build_structured_prompt
from app.schemas.prompts import PromptStrategyInfo
from app.schemas.study_pack import DifficultyLevel, PromptStrategyId

PromptBuilder = Callable[[str, DifficultyLevel], PromptBundle]

_STRATEGY_BUILDERS: dict[PromptStrategyId, PromptBuilder] = {
    "basic": build_basic_prompt,
    "role": build_role_prompt,
    "few_shot": build_few_shot_prompt,
    "structured": build_structured_prompt,
    "clear": build_clear_prompt,
}

_SAMPLE_PREVIEW_TEXT = "<LECTURE_NOTES_TEXT>"


def build_prompt(strategy: PromptStrategyId, text: str, difficulty: DifficultyLevel) -> PromptBundle:
    """Render a PromptBundle for the requested prompt strategy and difficulty."""
    builder = _STRATEGY_BUILDERS[strategy]
    return builder(text, difficulty)


def list_strategy_metadata() -> list[PromptStrategyInfo]:
    """Return metadata and template previews for all five implemented prompt strategies."""
    specs: list[tuple[PromptStrategyId, str, str, list[str], bool]] = [
        (
            "basic",
            "Basic Zero-Shot",
            "Minimal baseline instruction asking for study outputs without role framing, exemplars, or JSON schema enforcement.",
            ["Zero-shot instruction", "Source-fidelity constraint"],
            False,
        ),
        (
            "role",
            "Role Prompting",
            "Assigns a university instructional designer persona calibrated to Beginner, Intermediate, or Advanced learners.",
            ["Persona framing", "Difficulty calibration", "Structured schema"],
            True,
        ),
        (
            "few_shot",
            "Few-Shot Prompting",
            "Provides curated input-to-output exemplars demonstrating terminology preservation and source-vs-example separation.",
            ["In-context exemplars", "Source vs. example split", "Structured schema"],
            True,
        ),
        (
            "structured",
            "Structured Output Prompting",
            "Enforces an explicit JSON field contract and exact 5-line summary array via Gemini schema constraints.",
            ["Explicit JSON contract", "Exact 5-line enforcement", "Gap reporting"],
            True,
        ),
        (
            "clear",
            "CLEAR Framework (Optimized)",
            "Combines Context, Length & Format, Examples, Audience & Tone, and Rules & Guardrails for maximum accuracy and consistency.",
            [
                "Context boundaries",
                "Length & 5-line format lock",
                "Few-shot examples",
                "Audience calibration",
                "Anti-hallucination guardrails",
            ],
            True,
        ),
    ]

    result: list[PromptStrategyInfo] = []
    for strategy_id, name, description, techniques, uses_schema in specs:
        preview_bundle = build_prompt(strategy_id, _SAMPLE_PREVIEW_TEXT, "intermediate")
        preview = (
            f"[SYSTEM]\n{preview_bundle.system_instruction}\n\n[USER]\n{preview_bundle.user_prompt}"
            if preview_bundle.system_instruction
            else preview_bundle.user_prompt
        )
        result.append(
            PromptStrategyInfo(
                id=strategy_id,
                name=name,
                description=description,
                uses_structured_schema=uses_schema,
                techniques_applied=techniques,
                clear_breakdown=CLEAR_BREAKDOWN if strategy_id == "clear" else None,
                sample_prompt_preview=preview,
            )
        )
    return result
