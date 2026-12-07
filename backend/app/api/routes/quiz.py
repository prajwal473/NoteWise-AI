"""Optional Quiz Mode API routes."""

from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.schemas.quiz import (
    QuizGenerateRequest,
    QuizGenerateResponse,
    QuizGradeRequest,
    QuizGradeResponse,
)
from app.services.gemini_client import AIModelClient, get_gemini_client
from app.services.quiz_service import generate_quiz, grade_quiz

router = APIRouter(prefix="/quiz", tags=["quiz"])


@router.post("/generate", response_model=QuizGenerateResponse)
def generate_quiz_endpoint(
    payload: QuizGenerateRequest,
    ai_client: AIModelClient = Depends(get_gemini_client),
    settings: Settings = Depends(get_settings),
) -> QuizGenerateResponse:
    """Generate optional source-grounded multiple-choice questions."""
    return generate_quiz(ai_client=ai_client, request=payload, settings=settings)


@router.post("/grade", response_model=QuizGradeResponse)
def grade_quiz_endpoint(payload: QuizGradeRequest) -> QuizGradeResponse:
    """Grade student answers and return final score with grounded explanations."""
    return grade_quiz(payload)
