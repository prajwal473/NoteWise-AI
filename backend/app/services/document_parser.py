"""Document ingestion and normalization service for pasted text, TXT, and PDF files."""

from io import BytesIO
from pathlib import Path
import re
from pypdf import PdfReader
from pypdf.errors import PdfReadError

from app.core.config import Settings
from app.core.errors import (
    DocumentParseError,
    FileTooLargeError,
    InvalidInputError,
    UnsupportedFileError,
)
from app.schemas.ingest import IngestResponse

SUPPORTED_EXTENSIONS = {".pdf", ".txt"}


def normalize_text(text: str) -> str:
    """Normalize line endings and whitespace while preserving paragraph structure."""
    cleaned = text.replace("\r\n", "\n").replace("\r", "\n").replace("\x00", "")
    # Collapse horizontal whitespace per line and strip trailing spaces.
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in cleaned.split("\n")]
    joined = "\n".join(lines)
    # Collapse 3+ consecutive newlines down to a single blank line.
    joined = re.sub(r"\n{3,}", "\n\n", joined)
    return joined.strip()


def _count_words(text: str) -> int:
    return len(re.findall(r"\b\w+\b", text))


def _unique_word_count(text: str) -> int:
    return len({w.lower() for w in re.findall(r"\b[a-zA-Z0-9]{2,}\b", text)})


def evaluate_sufficiency(text: str, settings: Settings) -> tuple[bool, str | None, list[str]]:
    """Determine whether extracted notes contain enough substance for reliable study generation."""
    warnings: list[str] = []
    char_count = len(text)
    word_count = _count_words(text)
    unique_words = _unique_word_count(text)

    if char_count < settings.min_input_chars or word_count < settings.min_input_words:
        reason = (
            f"Source material is too brief ({word_count} words, {char_count} characters). "
            f"Provide at least {settings.min_input_words} words and {settings.min_input_chars} characters "
            "to generate accurate study material without guessing."
        )
        warnings.append(reason)
        return False, reason, warnings

    if unique_words < 10:
        reason = (
            "Source material lacks enough distinct concepts or vocabulary to summarize reliably "
            f"(only {unique_words} distinct terms detected)."
        )
        warnings.append(reason)
        return False, reason, warnings

    return True, None, warnings


def _apply_truncation(text: str, settings: Settings) -> tuple[str, bool, list[str]]:
    if len(text) <= settings.max_input_chars:
        return text, False, []

    sliced = text[: settings.max_input_chars]
    # Try to trim back to the last whitespace so we do not cut mid-word.
    last_space = sliced.rfind(" ")
    if last_space > int(settings.max_input_chars * 0.85):
        sliced = sliced[:last_space]
    sliced = sliced.rstrip()

    warning = (
        f"Input exceeded {settings.max_input_chars:,} characters and was truncated to "
        f"{len(sliced):,} characters."
    )
    return sliced, True, [warning]


def process_pasted_text(text: str, settings: Settings) -> IngestResponse:
    """Validate and normalize pasted lecture notes."""
    normalized = normalize_text(text)
    if not normalized:
        raise InvalidInputError(
            "EMPTY_INPUT",
            "Lecture notes cannot be empty. Paste notes or upload a PDF/TXT file.",
        )

    final_text, was_truncated, warnings = _apply_truncation(normalized, settings)
    is_sufficient, insufficiency_reason, suff_warnings = evaluate_sufficiency(final_text, settings)
    warnings.extend(suff_warnings)

    return IngestResponse(
        source_type="paste",
        filename=None,
        extracted_text=final_text,
        char_count=len(final_text),
        word_count=_count_words(final_text),
        page_count=None,
        was_truncated=was_truncated,
        is_sufficient=is_sufficient,
        insufficiency_reason=insufficiency_reason,
        warnings=warnings,
    )


def _validate_upload_basics(filename: str | None, raw_bytes: bytes, settings: Settings) -> str:
    if not filename:
        raise UnsupportedFileError("Uploaded file must have a valid filename (.pdf or .txt).")

    ext = Path(filename).suffix.lower()
    if ext not in SUPPORTED_EXTENSIONS:
        raise UnsupportedFileError(
            f"Unsupported file type '{ext or 'unknown'}'. Only .pdf and .txt files are allowed.",
            details={"allowed_extensions": sorted(SUPPORTED_EXTENSIONS)},
        )

    if len(raw_bytes) == 0:
        raise DocumentParseError("EMPTY_FILE", f"The uploaded file '{filename}' is empty.")

    if len(raw_bytes) > settings.max_upload_bytes:
        raise FileTooLargeError(
            f"File '{filename}' exceeds the maximum allowed size of {settings.max_upload_mb} MB.",
            details={"max_upload_mb": settings.max_upload_mb},
        )

    return ext


def extract_from_txt(raw_bytes: bytes, filename: str, settings: Settings) -> IngestResponse:
    """Decode and normalize a .txt lecture notes file."""
    if b"\x00" in raw_bytes:
        raise DocumentParseError(
            "INVALID_TEXT_FILE",
            f"File '{filename}' appears to contain binary data rather than plain text.",
        )

    warnings: list[str] = []
    try:
        decoded = raw_bytes.decode("utf-8-sig")
    except UnicodeDecodeError:
        decoded = raw_bytes.decode("latin-1")
        warnings.append("File was not valid UTF-8 and was decoded using Latin-1 fallback.")

    normalized = normalize_text(decoded)
    if not normalized:
        raise DocumentParseError(
            "EMPTY_TEXT_CONTENT",
            f"File '{filename}' contains no readable text.",
        )

    final_text, was_truncated, trunc_warnings = _apply_truncation(normalized, settings)
    warnings.extend(trunc_warnings)

    is_sufficient, insufficiency_reason, suff_warnings = evaluate_sufficiency(final_text, settings)
    warnings.extend(suff_warnings)

    return IngestResponse(
        source_type="txt",
        filename=filename,
        extracted_text=final_text,
        char_count=len(final_text),
        word_count=_count_words(final_text),
        page_count=None,
        was_truncated=was_truncated,
        is_sufficient=is_sufficient,
        insufficiency_reason=insufficiency_reason,
        warnings=warnings,
    )


def extract_from_pdf(raw_bytes: bytes, filename: str, settings: Settings) -> IngestResponse:
    """Extract and normalize text from a PDF lecture notes file using PyPDF."""
    warnings: list[str] = []

    try:
        reader = PdfReader(BytesIO(raw_bytes))
    except (PdfReadError, Exception) as exc:
        raise DocumentParseError(
            "CORRUPT_PDF",
            f"Could not read PDF '{filename}'. Ensure it is a valid, uncorrupted PDF file.",
        ) from exc

    if reader.is_encrypted:
        try:
            decrypt_result = reader.decrypt("")
            if decrypt_result == 0:
                raise DocumentParseError(
                    "ENCRYPTED_PDF",
                    f"PDF '{filename}' is password-protected. Please remove the password and retry.",
                )
        except DocumentParseError:
            raise
        except Exception as exc:
            raise DocumentParseError(
                "ENCRYPTED_PDF",
                f"PDF '{filename}' is encrypted and could not be opened.",
            ) from exc

    try:
        page_count = len(reader.pages)
    except Exception as exc:
        raise DocumentParseError(
            "CORRUPT_PDF",
            f"Could not inspect pages in PDF '{filename}'.",
        ) from exc

    if page_count == 0:
        raise DocumentParseError("EMPTY_PDF", f"PDF '{filename}' contains zero pages.")

    page_texts: list[str] = []
    blank_pages = 0
    for page in reader.pages:
        try:
            raw_page_text = page.extract_text() or ""
        except Exception:
            raw_page_text = ""
        cleaned_page = normalize_text(raw_page_text)
        if cleaned_page:
            page_texts.append(cleaned_page)
        else:
            blank_pages += 1

    combined = normalize_text("\n\n".join(page_texts))
    if not combined:
        raise DocumentParseError(
            "NO_EXTRACTABLE_TEXT",
            f"No selectable text could be extracted from '{filename}'. "
            "Scanned or image-only PDFs are not supported.",
        )

    if blank_pages > 0:
        warnings.append(
            f"{blank_pages} of {page_count} PDF page(s) contained no extractable text (possibly images or slides)."
        )

    final_text, was_truncated, trunc_warnings = _apply_truncation(combined, settings)
    warnings.extend(trunc_warnings)

    is_sufficient, insufficiency_reason, suff_warnings = evaluate_sufficiency(final_text, settings)
    warnings.extend(suff_warnings)

    return IngestResponse(
        source_type="pdf",
        filename=filename,
        extracted_text=final_text,
        char_count=len(final_text),
        word_count=_count_words(final_text),
        page_count=page_count,
        was_truncated=was_truncated,
        is_sufficient=is_sufficient,
        insufficiency_reason=insufficiency_reason,
        warnings=warnings,
    )


def ingest_uploaded_file(filename: str | None, raw_bytes: bytes, settings: Settings) -> IngestResponse:
    """Validate an uploaded PDF or TXT file and extract normalized lecture text."""
    ext = _validate_upload_basics(filename, raw_bytes, settings)
    safe_name = Path(filename or "upload").name
    if ext == ".pdf":
        return extract_from_pdf(raw_bytes, safe_name, settings)
    return extract_from_txt(raw_bytes, safe_name, settings)
