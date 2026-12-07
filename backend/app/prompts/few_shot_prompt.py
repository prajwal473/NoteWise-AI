"""Few-shot prompting strategy with curated source-faithful exemplars."""

from app.prompts.base import (
    DIFFICULTY_PROFILES,
    PromptBundle,
    SOURCE_FIDELITY_GUARDRAIL,
)
from app.schemas.study_pack import DifficultyLevel

FEW_SHOT_EXEMPLAR = """EXAMPLE INPUT:
"The Translation Lookaside Buffer (TLB) is a small, fast hardware cache inside the MMU that stores recent virtual-to-physical page number translations. On a TLB hit, physical memory is accessed without reading the page table in RAM."

EXAMPLE OUTPUT (JSON):
{
  "is_source_sufficient": true,
  "source_gaps": [],
  "simplified_notes": [
    {
      "heading": "Role of the Translation Lookaside Buffer (TLB)",
      "source_explanation": "The TLB is a fast hardware cache inside the Memory Management Unit (MMU) that holds recent virtual-to-physical page mappings. When a lookup succeeds (a TLB hit), the system locates the physical address directly without performing an extra page-table read in RAM.",
      "illustrative_example": "Illustrative analogy: Checking a sticky note on your monitor for a phone number you just dialed instead of opening the full directory again.",
      "preserved_terms": ["Translation Lookaside Buffer (TLB)", "MMU", "TLB hit", "page table"]
    }
  ],
  "key_terms": [
    {
      "term": "Translation Lookaside Buffer (TLB)",
      "definition": "A small, high-speed hardware cache in the MMU storing recent virtual-to-physical page translations.",
      "source_context": "Prevents extra RAM page-table lookups on a TLB hit."
    }
  ],
  "flashcards": [
    {
      "question": "What happens during a TLB hit?",
      "answer": "The physical memory address is resolved from the TLB cache without reading the page table in RAM.",
      "topic": "Virtual Memory"
    }
  ],
  "five_line_summary": [
    "The Translation Lookaside Buffer (TLB) is a fast hardware cache located inside the MMU.",
    "It stores recent translations from virtual page numbers to physical page numbers.",
    "A TLB hit provides the physical mapping immediately from the cache.",
    "This avoids an additional memory read to the page table stored in RAM.",
    "Only facts stated in the lecture notes are included, preserving exact hardware terminology."
  ]
}"""


def build_few_shot_prompt(text: str, difficulty: DifficultyLevel) -> PromptBundle:
    """Build a few-shot prompt demonstrating terminology preservation and source-vs-example split."""
    profile = DIFFICULTY_PROFILES[difficulty]
    system_instruction = (
        "Follow the exact style, source grounding, and terminology discipline demonstrated in the exemplar.\n"
        f"Calibrate explanations for a {difficulty} learner ({profile['audience']}): {profile['style']}\n\n"
        f"{SOURCE_FIDELITY_GUARDRAIL}"
    )
    user_prompt = (
        f"{FEW_SHOT_EXEMPLAR}\n\n"
        "Now produce a JSON response in the same format for the following lecture notes.\n"
        "Ensure `five_line_summary` has exactly 5 single-line strings.\n\n"
        f"Lecture Notes:\n{text}"
    )
    return PromptBundle(
        strategy_id="few_shot",
        system_instruction=system_instruction,
        user_prompt=user_prompt,
        uses_structured_schema=True,
        temperature=0.25,
    )
