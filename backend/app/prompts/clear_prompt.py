"""CLEAR framework optimized prompt strategy."""

from app.prompts.base import (
    DIFFICULTY_PROFILES,
    PromptBundle,
    SOURCE_FIDELITY_GUARDRAIL,
)
from app.prompts.few_shot_prompt import FEW_SHOT_EXEMPLAR
from app.prompts.structured_prompt import SCHEMA_CONTRACT
from app.schemas.prompts import ClearBreakdown
from app.schemas.study_pack import DifficultyLevel

CLEAR_BREAKDOWN = ClearBreakdown(
    context=(
        "Treats the user-provided lecture notes as the sole factual authority, specifies the active "
        "difficulty tier (Beginner/Intermediate/Advanced), and frames the task as faithful academic simplification."
    ),
    length_and_format=(
        "Mandates structured JSON output with an exact 5-line summary array, concise key-term definitions, "
        "scannable concept blocks, and separate source_explanation vs. illustrative_example fields."
    ),
    examples=(
        "Embeds a curated few-shot exemplar demonstrating verbatim terminology preservation, "
        "source-grounded explanations, and clearly labeled illustrative analogies."
    ),
    audience_and_tone=(
        "Adapts vocabulary depth and pacing to Beginner (accessible + step-by-step), "
        "Intermediate (balanced academic precision), or Advanced (full technical rigor)."
    ),
    rules_and_guardrails=(
        "Prohibits invented facts/statistics/citations, enforces verbatim preservation of domain terminology, "
        "separates examples from source claims, and requires explicit source_gaps reporting when notes are sparse."
    ),
)


def build_clear_prompt(text: str, difficulty: DifficultyLevel) -> PromptBundle:
    """Build the full CLEAR-framework optimized prompt."""
    profile = DIFFICULTY_PROFILES[difficulty]

    system_instruction = (
        "You are NoteWise AI's Academic Instructional Designer.\n\n"
        "[C - CONTEXT]\n"
        "You are transforming raw college lecture notes into accurate, self-contained study material. "
        "The supplied lecture notes are the ONLY authoritative source of truth.\n\n"
        "[A - AUDIENCE & TONE]\n"
        f"Target Difficulty: {difficulty.upper()} ({profile['audience']}).\n"
        f"Tone & Depth Rule: {profile['style']}\n\n"
        "[R - RULES & GUARDRAILS]\n"
        f"{SOURCE_FIDELITY_GUARDRAIL}\n"
        "6. Never merge an illustrative analogy into `source_explanation`; place analogies solely in `illustrative_example` "
        "prefixed with 'Illustrative example: ' or 'Illustrative analogy: '.\n"
        "7. If source notes are too sparse to support rich flashcards or multiple concepts, set `is_source_sufficient` "
        "to false and record missing details in `source_gaps`."
    )

    user_prompt = (
        "[L - LENGTH & FORMAT]\n"
        f"{SCHEMA_CONTRACT}\n"
        "- Produce 2 to 6 focused `simplified_notes` concepts (or fewer if source notes are brief).\n"
        "- Extract 3 to 10 high-value `key_terms` directly present in the notes.\n"
        "- Create 3 to 8 grounded `flashcards` testing core definitions, relationships, or processes from the notes.\n"
        "- `five_line_summary` MUST contain EXACTLY 5 single-line sentences capturing the core ideas in order.\n\n"
        "[E - EXAMPLES]\n"
        f"{FEW_SHOT_EXEMPLAR}\n\n"
        "Now apply the CLEAR framework above to the following lecture notes:\n\n"
        f"Lecture Notes:\n{text}"
    )

    return PromptBundle(
        strategy_id="clear",
        system_instruction=system_instruction,
        user_prompt=user_prompt,
        uses_structured_schema=True,
        temperature=0.2,
    )
