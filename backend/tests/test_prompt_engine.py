"""Unit tests for all five prompt strategies and Basic-vs-CLEAR comparison."""

import json
import pytest

from app.core.config import Settings
from app.core.errors import AIInvalidResponseError, InvalidInputError
from app.prompts.registry import build_prompt, list_strategy_metadata
from app.schemas.study_pack import PromptStrategyId, StudyPackOutput
from app.services.prompt_engine import (
    compare_basic_vs_clear,
    generate_with_strategy,
    parse_study_pack_json,
)

SAMPLE_NOTES = (
    "In operating systems, virtual memory decouples logical addresses used by processes from physical RAM frames. "
    "The Memory Management Unit (MMU) uses a page table to translate virtual pages into physical frames, while the "
    "Translation Lookaside Buffer (TLB) caches recent translations to avoid extra memory lookups."
)

VALID_STUDY_JSON = json.dumps(
    {
        "is_source_sufficient": True,
        "source_gaps": [],
        "simplified_notes": [
            {
                "heading": "Virtual Memory and Address Translation",
                "source_explanation": (
                    "Virtual memory separates logical process addresses from physical RAM frames. "
                    "The MMU translates pages using a page table, and the TLB caches recent mappings."
                ),
                "illustrative_example": "Illustrative analogy: A quick-access bookmark before checking the full index.",
                "preserved_terms": ["Memory Management Unit (MMU)", "page table", "Translation Lookaside Buffer (TLB)"],
            }
        ],
        "key_terms": [
            {
                "term": "Translation Lookaside Buffer (TLB)",
                "definition": "A cache storing recent virtual-to-physical page translations.",
                "source_context": "Reduces extra memory lookups during address translation.",
            }
        ],
        "flashcards": [
            {
                "question": "What component translates virtual pages into physical frames?",
                "answer": "The Memory Management Unit (MMU) using the page table.",
                "topic": "Operating Systems",
            }
        ],
        "five_line_summary": [
            "Virtual memory decouples logical addresses from physical RAM frames.",
            "Processes reference logical addresses rather than raw hardware locations.",
            "The MMU translates virtual pages via a page table.",
            "The TLB caches recent page translations to speed up lookups.",
            "All concepts above come strictly from the provided lecture notes.",
        ],
    }
)


class _RecordingFakeAIClient:
    """Mock AIModelClient returning deterministic outputs per call."""

    def __init__(self, responses: list[str]) -> None:
        self._responses = list(responses)
        self.calls: list[dict] = []

    def generate(
        self,
        *,
        prompt: str,
        system_instruction: str | None = None,
        temperature: float = 0.2,
        response_schema=None,
    ) -> str:
        self.calls.append(
            {
                "prompt": prompt,
                "system_instruction": system_instruction,
                "temperature": temperature,
                "response_schema": response_schema,
            }
        )
        return self._responses.pop(0)


@pytest.mark.parametrize(
    "strategy",
    ["basic", "role", "few_shot", "structured", "clear"],
)
def test_all_five_strategies_include_source_and_fidelity_rules(strategy: PromptStrategyId):
    bundle = build_prompt(strategy, SAMPLE_NOTES, "beginner")
    combined = f"{bundle.system_instruction or ''}\n{bundle.user_prompt}"
    assert "virtual memory" in combined.lower()
    assert "never invent" in combined.lower() or "do not invent" in combined.lower()
    assert "beginner" in combined.lower()


def test_clear_prompt_contains_all_five_clear_sections():
    bundle = build_prompt("clear", SAMPLE_NOTES, "advanced")
    combined = f"{bundle.system_instruction}\n{bundle.user_prompt}"
    for tag in [
        "[C - CONTEXT]",
        "[L - LENGTH & FORMAT]",
        "[E - EXAMPLES]",
        "[A - AUDIENCE & TONE]",
        "[R - RULES & GUARDRAILS]",
    ]:
        assert tag in combined
    assert bundle.uses_structured_schema is True


def test_list_strategy_metadata_returns_all_five():
    strategies = list_strategy_metadata()
    assert [s.id for s in strategies] == ["basic", "role", "few_shot", "structured", "clear"]
    clear_meta = next(s for s in strategies if s.id == "clear")
    assert clear_meta.clear_breakdown is not None


def test_parse_study_pack_json_strips_fences_and_rejects_bad_json():
    fenced = f"```json\n{VALID_STUDY_JSON}\n```"
    parsed = parse_study_pack_json(fenced)
    assert isinstance(parsed, StudyPackOutput)
    assert len(parsed.five_line_summary) == 5

    prose_wrapped = f"Here is the study pack:\n{VALID_STUDY_JSON}\nHope this helps!"
    parsed_prose = parse_study_pack_json(prose_wrapped)
    assert len(parsed_prose.five_line_summary) == 5

    with pytest.raises(AIInvalidResponseError):
        parse_study_pack_json("not json at all")


@pytest.mark.parametrize("strategy", ["basic", "role", "few_shot", "structured", "clear"])
def test_generate_with_strategy_uses_expected_schema_flag(strategy: PromptStrategyId):
    fake = _RecordingFakeAIClient([VALID_STUDY_JSON])
    bundle, _, pack = generate_with_strategy(fake, strategy, SAMPLE_NOTES, "intermediate")
    assert len(pack.five_line_summary) == 5
    expected_schema = StudyPackOutput if bundle.uses_structured_schema else None
    assert fake.calls[0]["response_schema"] is expected_schema


def test_compare_basic_vs_clear_handles_unstructured_basic_and_valid_clear():
    basic_prose = (
        "Here are simplified notes about virtual memory.\n"
        "Summary:\n"
        "1. Virtual memory uses pages.\n"
        "2. The MMU translates them.\n"
        "3. TLB helps speed it up.\n"
    )
    fake = _RecordingFakeAIClient([basic_prose, VALID_STUDY_JSON])
    result = compare_basic_vs_clear(fake, SAMPLE_NOTES, "intermediate", Settings(gemini_api_key=""))

    assert result.is_input_sufficient is True
    assert result.basic.structured_valid is False
    assert result.basic.five_line_compliant is False
    assert result.basic.summary_line_count == 3
    assert result.optimized_clear.structured_valid is True
    assert result.optimized_clear.five_line_compliant is True
    assert result.optimized_clear.summary_line_count == 5
    assert result.comparison_summary.structured_schema_gain is True
    assert result.comparison_summary.five_line_compliance_gain is True
    assert fake.calls[0]["response_schema"] is None
    assert fake.calls[1]["response_schema"] is StudyPackOutput


def test_compare_rejects_empty_input():
    fake = _RecordingFakeAIClient([])
    with pytest.raises(InvalidInputError) as exc_info:
        compare_basic_vs_clear(fake, "   \n ", "beginner", Settings(gemini_api_key=""))
    assert exc_info.value.error_code == "EMPTY_INPUT"


def test_compare_raises_when_clear_output_violates_five_lines():
    bad_clear = json.loads(VALID_STUDY_JSON)
    bad_clear["five_line_summary"] = ["Only one line."]
    fake = _RecordingFakeAIClient(["Basic prose output", json.dumps(bad_clear)])

    with pytest.raises(AIInvalidResponseError):
        compare_basic_vs_clear(fake, SAMPLE_NOTES, "intermediate", Settings(gemini_api_key=""))
