"""Pydantic schemas for optional multiple-choice Quiz Mode grounded in source notes."""

from pydantic import BaseModel, Field, field_validator

from app.schemas.study_pack import DifficultyLevel, Flashcard, clean_model_text


class QuizQuestion(BaseModel):
    """Single multiple-choice question with four options and a source-grounded explanation."""

    id: str = Field(..., min_length=1, max_length=32)
    question: str = Field(..., min_length=5)
    options: list[str] = Field(..., min_length=4, max_length=4)
    correct_option_index: int = Field(..., ge=0, le=3)
    grounded_explanation: str = Field(
        ...,
        min_length=5,
        description="Explanation referencing only facts present in the source lecture notes.",
    )

    @field_validator("question", "grounded_explanation")
    @classmethod
    def _clean_question_text(cls, value: str) -> str:
        cleaned = clean_model_text(value)
        if not cleaned:
            raise ValueError("Quiz question and explanation must not be blank.")
        return cleaned

    @field_validator("options")
    @classmethod
    def _validate_four_non_empty_options(cls, options: list[str]) -> list[str]:
        if len(options) != 4:
            raise ValueError("Each quiz question must have exactly 4 options.")
        cleaned = [clean_model_text(opt) for opt in options]
        if any(not opt for opt in cleaned):
            raise ValueError("Quiz options must not be blank.")
        return cleaned


class QuizModelOutput(BaseModel):
    """Structured model output schema for generated MCQ questions."""

    questions: list[QuizQuestion] = Field(..., min_length=1)


class QuizGenerateRequest(BaseModel):
    """Request payload to generate optional MCQs from source notes."""

    text: str = Field(..., min_length=1)
    difficulty: DifficultyLevel = "intermediate"
    num_questions: int = Field(default=5, ge=3, le=10)
    flashcards: list[Flashcard] | None = None


class QuizGenerateResponse(BaseModel):
    """Generated MCQ quiz response."""

    difficulty: DifficultyLevel
    questions: list[QuizQuestion]
    latency_ms: float = Field(..., ge=0.0)


class QuizGradeRequest(BaseModel):
    """Student answer submission for grading against generated quiz questions."""

    questions: list[QuizQuestion] = Field(..., min_length=1)
    answers: dict[str, int] = Field(default_factory=dict)


class QuizQuestionFeedback(BaseModel):
    """Per-question grading feedback and grounded explanation."""

    question_id: str
    question: str
    selected_option_index: int | None
    correct_option_index: int
    is_correct: bool
    grounded_explanation: str


class QuizGradeResponse(BaseModel):
    """Final quiz score and per-question grounded feedback."""

    score: int = Field(..., ge=0)
    total: int = Field(..., ge=1)
    percentage: float = Field(..., ge=0.0, le=100.0)
    feedback: list[QuizQuestionFeedback]
