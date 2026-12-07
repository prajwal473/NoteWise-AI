"""Optional MCQ Quiz Mode generation and grading service grounded in source notes."""

import json
from time import perf_counter
from pydantic import ValidationError

from app.core.config import Settings
from app.core.errors import AIInvalidResponseError
from app.prompts.base import DIFFICULTY_PROFILES, SOURCE_FIDELITY_GUARDRAIL
from app.schemas.quiz import (
    QuizGenerateRequest,
    QuizGenerateResponse,
    QuizGradeRequest,
    QuizGradeResponse,
    QuizModelOutput,
    QuizQuestionFeedback,
)
from app.services.gemini_client import AIModelClient
from app.services.prompt_engine import strip_markdown_fences
from app.services.study_generator import _validate_and_prepare_source


def generate_quiz(
    ai_client: AIModelClient,
    request: QuizGenerateRequest,
    settings: Settings,
) -> QuizGenerateResponse:
    """Generate multiple-choice questions strictly grounded in the source lecture notes."""
    normalized, _ = _validate_and_prepare_source(request.text, settings)
    profile = DIFFICULTY_PROFILES[request.difficulty]

    system_instruction = (
        "You are NoteWise AI's Assessment Designer creating optional practice MCQs.\n"
        f"Target Difficulty ({request.difficulty.upper()}): {profile['audience']}.\n"
        f"Style Guidance: {profile['style']}\n\n"
        f"{SOURCE_FIDELITY_GUARDRAIL}"
    )

    flashcard_context = ""
    if request.flashcards:
        qa_lines = [f"- Q: {c.question} | A: {c.answer}" for c in request.flashcards[:8]]
        flashcard_context = (
            "OPTIONAL FLASHCARD TOPICS TO COMPLEMENT (still verify against source notes):\n"
            + "\n".join(qa_lines)
            + "\n\n"
        )

    prompt = (
        f"Generate {request.num_questions} multiple-choice questions as JSON matching QuizModelOutput.\n"
        "Rules:\n"
        "- Give each question a unique `id` like 'q1', 'q2', etc.\n"
        "- Provide exactly 4 plausible options per question (`options`).\n"
        "- Set `correct_option_index` (0 to 3) to the single best answer supported by the notes.\n"
        "- Write `grounded_explanation` citing only facts from the source lecture notes.\n\n"
        f"{flashcard_context}"
        f"Lecture Notes:\n{normalized}"
    )

    t0 = perf_counter()
    raw_output = ai_client.generate(
        prompt=prompt,
        system_instruction=system_instruction,
        temperature=0.25,
        response_schema=QuizModelOutput,
    )
    latency_ms = (perf_counter() - t0) * 1000.0

    cleaned = strip_markdown_fences(raw_output)
    try:
        payload = json.loads(cleaned)
        parsed = QuizModelOutput.model_validate(payload)
    except json.JSONDecodeError as exc:
        raise AIInvalidResponseError(
            "Quiz output from model was not valid JSON. Please try generating the quiz again.",
            details={"reason": str(exc)},
        ) from exc
    except ValidationError as exc:
        field_summary = "; ".join(
            f"{'.'.join(str(part) for part in err.get('loc', []))}: {err.get('msg', 'invalid')}"
            for err in exc.errors()[:3]
        )
        raise AIInvalidResponseError(
            f"Quiz output failed validation ({field_summary}). Please try again.",
            details={"validation_errors": exc.errors()},
        ) from exc

    return QuizGenerateResponse(
        difficulty=request.difficulty,
        questions=parsed.questions,
        latency_ms=round(latency_ms, 2),
    )


def grade_quiz(request: QuizGradeRequest) -> QuizGradeResponse:
    """Grade student multiple-choice answers and return grounded explanations."""
    score = 0
    feedback: list[QuizQuestionFeedback] = []

    for q in request.questions:
        selected = request.answers.get(q.id)
        is_correct = selected is not None and selected == q.correct_option_index
        if is_correct:
            score += 1
        feedback.append(
            QuizQuestionFeedback(
                question_id=q.id,
                question=q.question,
                selected_option_index=selected,
                correct_option_index=q.correct_option_index,
                is_correct=is_correct,
                grounded_explanation=q.grounded_explanation,
            )
        )

    total = len(request.questions)
    percentage = round((score / total) * 100.0, 2)
    return QuizGradeResponse(
        score=score,
        total=total,
        percentage=percentage,
        feedback=feedback,
    )
