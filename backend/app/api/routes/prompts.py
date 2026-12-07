"""Prompt engineering inspection and Basic-vs-CLEAR comparison routes."""

from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.prompts.registry import list_strategy_metadata
from app.schemas.prompts import (
    PromptComparisonRequest,
    PromptComparisonResponse,
    PromptRunRequest,
    PromptRunResponse,
    PromptStrategyInfo,
)
from app.services.gemini_client import AIModelClient, get_gemini_client
from app.services.prompt_engine import compare_basic_vs_clear, run_single_strategy

router = APIRouter(prefix="/prompts", tags=["prompts"])


@router.get("/strategies", response_model=list[PromptStrategyInfo])
def get_prompt_strategies() -> list[PromptStrategyInfo]:
    """Return metadata, CLEAR breakdown, and previews for all five prompt strategies."""
    return list_strategy_metadata()


@router.post("/run", response_model=PromptRunResponse)
def run_prompt_strategy(
    payload: PromptRunRequest,
    ai_client: AIModelClient = Depends(get_gemini_client),
    settings: Settings = Depends(get_settings),
) -> PromptRunResponse:
    """Run a selected prompt engineering strategy and return output + structural metrics."""
    return run_single_strategy(
        ai_client=ai_client,
        strategy=payload.strategy,
        text=payload.text,
        difficulty=payload.difficulty,
        settings=settings,
    )


@router.post("/compare", response_model=PromptComparisonResponse)
def compare_prompts(
    payload: PromptComparisonRequest,
    ai_client: AIModelClient = Depends(get_gemini_client),
    settings: Settings = Depends(get_settings),
) -> PromptComparisonResponse:
    """Run Basic and CLEAR prompt strategies on identical lecture notes."""
    return compare_basic_vs_clear(
        ai_client=ai_client,
        text=payload.text,
        difficulty=payload.difficulty,
        settings=settings,
    )
