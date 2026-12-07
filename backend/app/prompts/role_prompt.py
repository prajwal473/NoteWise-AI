"""Role-prompting strategy with difficulty-calibrated academic persona."""

from app.prompts.base import (
    DIFFICULTY_PROFILES,
    PromptBundle,
    SOURCE_FIDELITY_GUARDRAIL,
)
from app.schemas.study_pack import DifficultyLevel


def build_role_prompt(text: str, difficulty: DifficultyLevel) -> PromptBundle:
    """Build a role-based prompt assigning an academic instructional designer persona."""
    profile = DIFFICULTY_PROFILES[difficulty]
    system_instruction = (
        "You are an expert Academic Instructional Designer and University Teaching Fellow. "
        "Your job is to transform dense lecture notes into clear, exam-ready study material "
        "without distorting or inventing technical facts.\n\n"
        f"Target Learner ({difficulty.title()}): {profile['audience']}.\n"
        f"Pedagogical Guidance: {profile['style']}\n\n"
        f"{SOURCE_FIDELITY_GUARDRAIL}"
    )
    user_prompt = (
        "Transform the lecture notes below into:\n"
        "1. Simplified Notes (with preserved technical terms and clearly labeled illustrative examples if helpful)\n"
        "2. Key Terms & Definitions\n"
        "3. Question-and-Answer Flashcards\n"
        "4. An exact Five-Line Summary (strictly 5 single-line statements)\n\n"
        "Return valid JSON matching the StudyPackOutput schema.\n\n"
        f"Lecture Notes:\n{text}"
    )
    return PromptBundle(
        strategy_id="role",
        system_instruction=system_instruction,
        user_prompt=user_prompt,
        uses_structured_schema=True,
        temperature=0.3,
    )
