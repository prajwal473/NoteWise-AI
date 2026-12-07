"""Basic zero-shot baseline prompt strategy."""

from app.prompts.base import PromptBundle, SOURCE_FIDELITY_GUARDRAIL
from app.schemas.study_pack import DifficultyLevel


def build_basic_prompt(text: str, difficulty: DifficultyLevel) -> PromptBundle:
    """Build a minimal zero-shot baseline prompt for experimental comparison."""
    user_prompt = (
        f"Simplify these lecture notes for a {difficulty} student.\n"
        "Include simplified notes, key terms with definitions, study flashcards, and a 5-line summary.\n"
        "Only use facts from the provided notes, preserve technical terms, and do not invent information.\n\n"
        f"Lecture Notes:\n{text}"
    )
    return PromptBundle(
        strategy_id="basic",
        system_instruction=SOURCE_FIDELITY_GUARDRAIL,
        user_prompt=user_prompt,
        uses_structured_schema=False,
        temperature=0.4,
    )
