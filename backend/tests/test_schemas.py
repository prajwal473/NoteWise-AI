"""Unit tests for strict StudyPackOutput and five-line summary Pydantic validation."""

from pydantic import ValidationError
import pytest

from app.schemas.study_pack import SimplifiedConcept, StudyPackOutput


def _valid_payload(**overrides) -> dict:
    base = {
        "is_source_sufficient": True,
        "source_gaps": [],
        "simplified_notes": [
            {
                "heading": "Virtual Memory Paging",
                "source_explanation": "Paging divides logical memory into fixed-size pages mapped to physical frames.",
                "illustrative_example": "Illustrative analogy: Matching numbered book pages to shelf slots.",
                "preserved_terms": ["paging", "pages", "frames"],
            }
        ],
        "key_terms": [
            {
                "term": "Page Table",
                "definition": "A data structure mapping virtual pages to physical RAM frames.",
                "source_context": "Consulted by the MMU during address translation.",
            }
        ],
        "flashcards": [
            {
                "question": "What does the page table store?",
                "answer": "Mappings between virtual page numbers and physical frame numbers.",
                "topic": "Virtual Memory",
            }
        ],
        "five_line_summary": [
            "Virtual memory separates logical process addresses from physical RAM.",
            "Memory is divided into fixed-size pages and physical frames.",
            "The MMU translates virtual addresses using a page table.",
            "A TLB caches recent page-to-frame mappings for faster lookup.",
            "Page faults occur when a referenced page is not currently in RAM.",
        ],
    }
    base.update(overrides)
    return base


def test_study_pack_valid_five_lines():
    pack = StudyPackOutput.model_validate(_valid_payload())
    assert len(pack.five_line_summary) == 5
    assert pack.simplified_notes[0].illustrative_example is not None


@pytest.mark.parametrize("line_count", [4, 6])
def test_study_pack_rejects_non_five_line_summary(line_count: int):
    lines = [f"Summary line {i}." for i in range(1, line_count + 1)]
    with pytest.raises(ValidationError):
        StudyPackOutput.model_validate(_valid_payload(five_line_summary=lines))


def test_study_pack_rejects_blank_summary_line():
    lines = ["Line 1.", "Line 2.", "   ", "Line 4.", "Line 5."]
    with pytest.raises(ValidationError):
        StudyPackOutput.model_validate(_valid_payload(five_line_summary=lines))


def test_study_pack_flattens_embedded_newlines_in_summary_line():
    lines = ["Line\n1.", "Line 2.", "Line 3.", "Line 4.", "Line 5."]
    pack = StudyPackOutput.model_validate(_valid_payload(five_line_summary=lines))
    assert pack.five_line_summary[0] == "Line 1."


def test_simplified_concept_normalizes_empty_optional_example():
    concept = SimplifiedConcept(
        heading="Operating Systems",
        source_explanation="An operating system manages hardware resources and process scheduling.",
        illustrative_example="   ",
        preserved_terms=["operating system"],
    )
    assert concept.illustrative_example is None


def test_five_line_summary_strips_duplicate_numbering_and_preserves_real_numbers():
    lines = [
        "1. TCP provides reliable byte-stream delivery.",
        "2) Flow control uses a sliding window.",
        "3 Congestion control adapts sending rate.",
        "Line 4: Retransmissions recover lost segments.",
        "404 errors belong to HTTP rather than TCP.",
    ]
    pack = StudyPackOutput.model_validate(_valid_payload(five_line_summary=lines))
    assert pack.five_line_summary == [
        "TCP provides reliable byte-stream delivery.",
        "Flow control uses a sliding window.",
        "Congestion control adapts sending rate.",
        "Retransmissions recover lost segments.",
        "404 errors belong to HTTP rather than TCP.",
    ]


def test_study_pack_decodes_html_entities_and_deduplicates_preserved_terms():
    payload = _valid_payload(
        simplified_notes=[
            {
                "heading": "TCP &amp; Flow Control",
                "source_explanation": "TCP ensures reliable&#x20;delivery and congestion control.",
                "illustrative_example": "Illustrative example:&#x20;Traffic lights &amp; lanes.",
                "preserved_terms": ["Transport layer", "TCP", "tcp", " flow&#x20;control "],
            }
        ]
    )
    pack = StudyPackOutput.model_validate(payload)
    concept = pack.simplified_notes[0]
    assert concept.heading == "TCP & Flow Control"
    assert concept.source_explanation == "TCP ensures reliable delivery and congestion control."
    assert concept.illustrative_example == "Illustrative example: Traffic lights & lanes."
    assert concept.preserved_terms == ["Transport layer", "TCP", "flow control"]
