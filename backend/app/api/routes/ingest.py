"""Lecture notes ingestion endpoints (pasted text, TXT, and PDF)."""

from fastapi import APIRouter, Depends, File, Form, UploadFile

from app.core.config import Settings, get_settings
from app.core.errors import InvalidInputError
from app.schemas.ingest import IngestResponse
from app.services.document_parser import ingest_uploaded_file, process_pasted_text

router = APIRouter(prefix="/ingest", tags=["ingest"])


@router.post("/extract", response_model=IngestResponse)
async def extract_notes(
    file: UploadFile | None = File(default=None),
    text: str | None = Form(default=None),
    settings: Settings = Depends(get_settings),
) -> IngestResponse:
    """Extract and validate lecture notes from either an uploaded PDF/TXT file or pasted text."""
    has_file = file is not None and bool(file.filename)
    has_text = text is not None and text.strip() != ""

    if has_file and has_text:
        raise InvalidInputError(
            "AMBIGUOUS_INPUT",
            "Provide either an uploaded file or pasted text, not both in the same request.",
        )

    if not has_file and not has_text:
        raise InvalidInputError(
            "EMPTY_INPUT",
            "Provide lecture notes as pasted text or upload a .pdf / .txt file.",
        )

    if has_file and file is not None:
        raw_bytes = await file.read()
        return ingest_uploaded_file(file.filename, raw_bytes, settings)

    return process_pasted_text(text or "", settings)
