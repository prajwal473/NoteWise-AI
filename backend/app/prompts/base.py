"""Shared prompt primitives, difficulty profiles, and source-fidelity rules."""

from dataclasses import dataclass

from app.schemas.study_pack import DifficultyLevel, PromptStrategyId


@dataclass(frozen=True)
class PromptBundle:
    """Rendered prompt payload and generation settings for a strategy."""

    strategy_id: PromptStrategyId
    system_instruction: str | None
    user_prompt: str
    uses_structured_schema: bool
    temperature: float


DIFFICULTY_PROFILES: dict[DifficultyLevel, dict[str, str]] = {
    "beginner": {
        "audience": "first-year undergraduate or newcomer encountering the topic for the first time",
        "style": (
            "Use plain, accessible language and break down jargon step by step, "
            "while still keeping the exact technical term visible in parentheses or preserved_terms."
        ),
    },
    "intermediate": {
        "audience": "college student with foundational background preparing for exams",
        "style": (
            "Balance intuitive clarity with formal academic precision, showing how key mechanisms "
            "or concepts connect without omitting essential terminology."
        ),
    },
    "advanced": {
        "audience": "upper-level undergraduate or graduate student seeking rigorous synthesis",
        "style": (
            "Maintain full technical rigor, dense conceptual precision, and formal terminology; "
            "simplify only by organizing and clarifying relationships rather than watering down depth."
        ),
    },
}

SOURCE_FIDELITY_GUARDRAIL = (
    "SOURCE FIDELITY RULES:\n"
    "1. Base every factual claim, definition, and flashcard strictly on the provided lecture notes.\n"
    "2. Never invent statistics, formulas, dates, citations, or mechanisms absent from the notes.\n"
    "3. Preserve exact technical terms from the source text.\n"
    "4. Keep source-grounded explanations strictly separate from any illustrative example.\n"
    "5. If the notes lack enough detail to explain a point, state that gap explicitly instead of guessing."
)
