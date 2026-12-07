"""Evaluation catalog, benchmark execution, and human-review audit routes."""

from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.schemas.evaluation import (
    EvaluationCatalogResponse,
    EvaluationRun,
    EvaluationRunRequest,
    HumanReviewSubmitRequest,
)
from app.services.evaluator import (
    EvaluationStore,
    execute_evaluation_run,
    get_evaluation_catalog,
    get_evaluation_store,
    submit_human_review,
)
from app.services.gemini_client import AIModelClient, get_gemini_client

router = APIRouter(prefix="/evaluation", tags=["evaluation"])


@router.get("/subjects", response_model=EvaluationCatalogResponse)
def list_evaluation_subjects() -> EvaluationCatalogResponse:
    """Return the three subject datasets, human-verified reference material, and rubric."""
    return get_evaluation_catalog()


@router.get("/runs", response_model=list[EvaluationRun])
def list_evaluation_runs(
    store: EvaluationStore = Depends(get_evaluation_store),
) -> list[EvaluationRun]:
    """Return saved reproducible evaluation runs."""
    return store.list_runs()


@router.post("/run", response_model=EvaluationRun)
def run_evaluation(
    payload: EvaluationRunRequest,
    ai_client: AIModelClient = Depends(get_gemini_client),
    settings: Settings = Depends(get_settings),
    store: EvaluationStore = Depends(get_evaluation_store),
) -> EvaluationRun:
    """Run Basic vs. CLEAR evaluation on identical subject inputs and compute automated checks."""
    return execute_evaluation_run(
        ai_client=ai_client,
        request=payload,
        settings=settings,
        store=store,
    )


@router.post("/runs/{run_id}/review", response_model=EvaluationRun)
def submit_review(
    run_id: str,
    payload: HumanReviewSubmitRequest,
    store: EvaluationStore = Depends(get_evaluation_store),
) -> EvaluationRun:
    """Save human rubric scores and manual hallucination audit for a subject output."""
    return submit_human_review(run_id=run_id, review=payload, store=store)
