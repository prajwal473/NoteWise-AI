"""Unit tests for Milestone 3 study generation and single-section regeneration."""

import json
import pytest

from app.core.config import Settings
from app.core.errors import AIInvalidResponseError, InvalidInputError
from app.schemas.study import (
    RegeneratedFiveLineSummary,
    RegeneratedFlashcards,
    RegeneratedKeyTerms,
    RegeneratedSimplifiedNotes,
    RegenerateSectionRequest,
    StudyGenerateRequest,
)
from app.schemas.study_pack import DifficultyLevel, StudyPackOutput
from app.services.study_generator import generate_study_pack, regenerate_study_section
from tests.test_prompt_engine import SAMPLE_NOTES, VALID_STUDY_JSON, _RecordingFakeAIClient


def _settings(**overrides) -> Settings:
    return Settings(gemini_api_key="unit-test-dummy-key", **overrides)


@pytest.mark.parametrize("difficulty", ["beginner", "intermediate", "advanced"])
def test_generate_study_pack_supports_all_three_difficulty_levels(difficulty: DifficultyLevel):
    fake_client = _RecordingFakeAIClient([VALID_STUDY_JSON])
    request = StudyGenerateRequest(
        text=SAMPLE_NOTES,
        difficulty=difficulty,
        prompt_strategy="clear",
        title="OS Virtual Memory",
    )

    result = generate_study_pack(fake_client, request, _settings())

    assert result.difficulty == difficulty
    assert result.title == "OS Virtual Memory"
    assert result.prompt_strategy == "clear"
    assert len(result.study_pack.simplified_notes) >= 1
    assert len(result.study_pack.key_terms) >= 1
    assert len(result.study_pack.flashcards) >= 1
    assert len(result.study_pack.five_line_summary) == 5
    assert result.study_pack.simplified_notes[0].illustrative_example is not None
    assert result.study_pack.simplified_notes[0].preserved_terms
    assert any("separately" in note.lower() for note in result.source_fidelity_notes)

    sent_system = fake_client.calls[0]["system_instruction"]
    assert difficulty.upper() in sent_system


def test_generate_study_pack_rejects_insufficient_source_material_preflight():
    fake_client = _RecordingFakeAIClient([])
    request = StudyGenerateRequest(text="Paging uses frames.", difficulty="beginner")

    with pytest.raises(InvalidInputError) as exc_info:
        generate_study_pack(fake_client, request, _settings())

    assert exc_info.value.error_code == "INSUFFICIENT_SOURCE_MATERIAL"
    assert len(fake_client.calls) == 0


def test_generate_study_pack_rejects_when_model_flags_insufficient_source():
    flagged = json.loads(VALID_STUDY_JSON)
    flagged["is_source_sufficient"] = False
    flagged["source_gaps"] = ["The notes mention terms without defining any mechanism."]
    fake_client = _RecordingFakeAIClient([json.dumps(flagged)])

    request = StudyGenerateRequest(text=SAMPLE_NOTES, difficulty="intermediate")
    with pytest.raises(InvalidInputError) as exc_info:
        generate_study_pack(fake_client, request, _settings())

    assert exc_info.value.error_code == "INSUFFICIENT_SOURCE_MATERIAL"
    assert "without defining any mechanism" in exc_info.value.message


def test_generate_study_pack_rejects_malformed_or_non_five_line_output():
    bad_summary = json.loads(VALID_STUDY_JSON)
    bad_summary["five_line_summary"] = ["Line 1", "Line 2", "Line 3"]
    fake_client = _RecordingFakeAIClient([json.dumps(bad_summary)])

    with pytest.raises(AIInvalidResponseError):
        generate_study_pack(
            fake_client,
            StudyGenerateRequest(text=SAMPLE_NOTES, difficulty="intermediate"),
            _settings(),
        )


def test_regenerate_section_simplified_notes():
    payload = {
        "simplified_notes": [
            {
                "heading": "MMU & TLB Lookup",
                "source_explanation": "The MMU checks the TLB first and falls back to the RAM page table.",
                "illustrative_example": "Illustrative analogy: Checking a desk sticky note before opening a binder.",
                "preserved_terms": ["MMU", "TLB", "page table"],
            }
        ]
    }
    fake_client = _RecordingFakeAIClient([json.dumps(payload)])
    existing = StudyPackOutput.model_validate(json.loads(VALID_STUDY_JSON))

    resp = regenerate_study_section(
        fake_client,
        RegenerateSectionRequest(
            text=SAMPLE_NOTES,
            difficulty="beginner",
            section="simplified_notes",
            existing_study_pack=existing,
            feedback_instruction="Use a simpler everyday analogy.",
        ),
        _settings(),
    )

    assert resp.section == "simplified_notes"
    assert resp.simplified_notes is not None and len(resp.simplified_notes) == 1
    assert resp.key_terms is None
    assert resp.flashcards is None
    assert resp.five_line_summary is None
    assert fake_client.calls[0]["response_schema"] is RegeneratedSimplifiedNotes
    assert "Use a simpler everyday analogy." in fake_client.calls[0]["prompt"]


def test_regenerate_section_key_terms():
    payload = {
        "key_terms": [
            {
                "term": "Memory Management Unit (MMU)",
                "definition": "Hardware unit translating virtual addresses into physical frames.",
                "source_context": "Uses page tables and TLB.",
            }
        ]
    }
    fake_client = _RecordingFakeAIClient([json.dumps(payload)])

    resp = regenerate_study_section(
        fake_client,
        RegenerateSectionRequest(text=SAMPLE_NOTES, difficulty="intermediate", section="key_terms"),
        _settings(),
    )

    assert resp.section == "key_terms"
    assert resp.key_terms is not None and resp.key_terms[0].term == "Memory Management Unit (MMU)"
    assert resp.simplified_notes is None
    assert fake_client.calls[0]["response_schema"] is RegeneratedKeyTerms


def test_regenerate_section_flashcards():
    payload = {
        "flashcards": [
            {
                "question": "Why does virtual memory use a TLB?",
                "answer": "To cache recent virtual-to-physical page translations and avoid extra RAM lookups.",
                "topic": "Virtual Memory",
            }
        ]
    }
    fake_client = _RecordingFakeAIClient([json.dumps(payload)])

    resp = regenerate_study_section(
        fake_client,
        RegenerateSectionRequest(text=SAMPLE_NOTES, difficulty="advanced", section="flashcards"),
        _settings(),
    )

    assert resp.section == "flashcards"
    assert resp.flashcards is not None and len(resp.flashcards) == 1
    assert fake_client.calls[0]["response_schema"] is RegeneratedFlashcards


def test_regenerate_section_five_line_summary_enforces_exact_five_lines():
    valid_summary = {
        "five_line_summary": [
            "Virtual memory separates logical addresses from physical RAM frames.",
            "Each process operates over virtual page numbers.",
            "The MMU translates virtual pages into physical frames via a page table.",
            "The TLB caches recent translations to skip extra RAM lookups.",
            "All statements strictly preserve the provided lecture terminology.",
        ]
    }
    fake_client = _RecordingFakeAIClient([json.dumps(valid_summary)])
    resp = regenerate_study_section(
        fake_client,
        RegenerateSectionRequest(text=SAMPLE_NOTES, difficulty="intermediate", section="five_line_summary"),
        _settings(),
    )
    assert resp.section == "five_line_summary"
    assert resp.five_line_summary is not None and len(resp.five_line_summary) == 5
    assert fake_client.calls[0]["response_schema"] is RegeneratedFiveLineSummary

    invalid_summary = {"five_line_summary": ["Line 1", "Line 2", "Line 3", "Line 4"]}
    bad_client = _RecordingFakeAIClient([json.dumps(invalid_summary)])
    with pytest.raises(AIInvalidResponseError):
        regenerate_study_section(
            bad_client,
            RegenerateSectionRequest(text=SAMPLE_NOTES, difficulty="intermediate", section="five_line_summary"),
            _settings(),
        )
