"""Structured output prompting strategy enforcing strict JSON schema rules."""

from app.prompts.base import (
    DIFFICULTY_PROFILES,
    PromptBundle,
    SOURCE_FIDELITY_GUARDRAIL,
)
from app.schemas.study_pack import DifficultyLevel

SCHEMA_CONTRACT = """REQUIRED JSON SCHEMA CONTRACT:
- is_source_sufficient (boolean): false only if the source text is too brief or fragmented to cover reliably.
- source_gaps (string[]): list any missing context rather than inventing facts (empty array if none).
- simplified_notes (array of objects):
  - heading (string)
  - source_explanation (string): grounded strictly in the provided notes
  - illustrative_example (string | null): optional clarifying example, clearly distinct from source facts
  - preserved_terms (string[]): verbatim technical terms retained from the notes
- key_terms (array of objects): { term, definition, source_context }
- flashcards (array of objects): { question, answer, topic }
- five_line_summary (string[]): MUST contain EXACTLY 5 concise single-line strings."""


def build_structured_prompt(text: str, difficulty: DifficultyLevel) -> PromptBundle:
    """Build a schema-constrained structured output prompt."""
    profile = DIFFICULTY_PROFILES[difficulty]
    system_instruction = (
        "You are a structured educational content generator. Output strictly valid JSON conforming "
        "to the required schema with no markdown fences or extra commentary.\n"
        f"Difficulty tier: {difficulty} — {profile['style']}\n\n"
        f"{SOURCE_FIDELITY_GUARDRAIL}"
    )
    user_prompt = (
        f"{SCHEMA_CONTRACT}\n\n"
        "Generate structured study material from the lecture notes below.\n\n"
        f"Lecture Notes:\n{text}"
    )
    return PromptBundle(
        strategy_id="structured",
        system_instruction=system_instruction,
        user_prompt=user_prompt,
        uses_structured_schema=True,
        temperature=0.2,
    )
