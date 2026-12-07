"""Schemas for document ingestion and source-sufficiency checks."""

from typing import Literal
from pydantic import BaseModel, Field


class IngestResponse(BaseModel):
    """Normalized lecture text and metadata returned by ingestion."""

    source_type: Literal["paste", "txt", "pdf"]
    filename: str | None = None
    extracted_text: str = Field(..., min_length=1)
    char_count: int = Field(..., ge=1)
    word_count: int = Field(..., ge=1)
    page_count: int | None = Field(default=None, ge=1)
    was_truncated: bool = False
    is_sufficient: bool
    insufficiency_reason: str | None = None
    warnings: list[str] = Field(default_factory=list)


class HealthResponse(BaseModel):
    """Health check payload."""

    status: Literal["ok"]
    app_name: str
    version: str
    gemini_configured: bool
