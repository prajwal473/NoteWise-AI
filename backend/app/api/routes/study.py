"""Study pack generation and single-section regeneration API routes."""

from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.schemas.study import (
    RegenerateSectionRequest,
    RegenerateSectionResponse,
    StudyGenerateRequest,
    StudyGenerateResponse,
)
from app.services.gemini_client import AIModelClient, get_gemini_client
from app.services.study_generator import generate_study_pack, regenerate_study_section

router = APIRouter(prefix="/study", tags=["study"])


@router.post("/generate", response_model=StudyGenerateResponse)
def generate_study_material(
    payload: StudyGenerateRequest,
    ai_client: AIModelClient = Depends(get_gemini_client),
    settings: Settings = Depends(get_settings),
) -> StudyGenerateResponse:
    """Generate simplified notes, key terms, flashcards, and an exact 5-line summary."""
    return generate_study_pack(ai_client=ai_client, request=payload, settings=settings)


@router.post("/regenerate-section", response_model=RegenerateSectionResponse)
def regenerate_section(
    payload: RegenerateSectionRequest,
    ai_client: AIModelClient = Depends(get_gemini_client),
    settings: Settings = Depends(get_settings),
) -> RegenerateSectionResponse:
    """Regenerate one requested study-pack section independently."""
    return regenerate_study_section(ai_client=ai_client, request=payload, settings=settings)
