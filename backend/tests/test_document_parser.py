"""Unit tests for document ingestion, normalization, and validation."""

from io import BytesIO
from pypdf import PdfWriter
import pytest

from app.core.config import Settings
from app.core.errors import (
    DocumentParseError,
    FileTooLargeError,
    InvalidInputError,
    UnsupportedFileError,
)
from app.services.document_parser import (
    ingest_uploaded_file,
    normalize_text,
    process_pasted_text,
)


def _build_pdf_with_text(lines: list[str]) -> bytes:
    """Create minimal valid PDF bytes containing extractable text lines."""
    text_ops = ["BT", "/F1 12 Tf", "72 720 Td"]
    for idx, line in enumerate(lines):
        escaped = line.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
        if idx > 0:
            text_ops.append("0 -16 Td")
        text_ops.append(f"({escaped}) Tj")
    text_ops.append("ET")
    stream_data = "\n".join(text_ops).encode("latin-1")

    objects = [
        b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
        (
            b"3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
            b"/Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n"
        ),
        b"4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
        (
            f"5 0 obj\n<< /Length {len(stream_data)} >>\nstream\n".encode("latin-1")
            + stream_data
            + b"\nendstream\nendobj\n"
        ),
    ]

    pdf = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for obj in objects:
        offsets.append(len(pdf))
        pdf.extend(obj)

    xref_pos = len(pdf)
    pdf.extend(f"xref\n0 {len(objects) + 1}\n".encode("latin-1"))
    pdf.extend(b"0000000000 65535 f \n")
    for offset in offsets[1:]:
        pdf.extend(f"{offset:010d} 00000 n \n".encode("latin-1"))
    pdf.extend(
        (
            f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\n"
            f"startxref\n{xref_pos}\n%%EOF\n"
        ).encode("latin-1")
    )
    return bytes(pdf)


def _settings(**overrides) -> Settings:
    return Settings(gemini_api_key="", **overrides)


def test_normalize_text_cleans_whitespace_and_newlines():
    raw = "Line one   with   spaces\r\n\r\n\r\n\r\nLine two\t\there  "
    assert normalize_text(raw) == "Line one with spaces\n\nLine two here"


def test_process_pasted_text_sufficient():
    notes = (
        "Virtual memory separates logical addresses used by processes from physical RAM frames. "
        "The Memory Management Unit translates virtual pages via page tables, and a TLB caches recent mappings "
        "to minimize address translation latency during execution."
    )
    result = process_pasted_text(notes, _settings())
    assert result.source_type == "paste"
    assert result.is_sufficient is True
    assert result.insufficiency_reason is None
    assert result.was_truncated is False
    assert result.word_count >= 20


def test_process_pasted_text_flags_insufficient_material():
    result = process_pasted_text("CPU scheduling is important.", _settings())
    assert result.is_sufficient is False
    assert result.insufficiency_reason is not None
    assert len(result.warnings) >= 1


def test_process_pasted_text_rejects_empty_input():
    with pytest.raises(InvalidInputError) as exc_info:
        process_pasted_text("   \n\t  ", _settings())
    assert exc_info.value.error_code == "EMPTY_INPUT"


def test_ingest_txt_file_and_truncation():
    long_notes = " ".join(["Operating systems manage processes, threads, and virtual memory frames."] * 20)
    settings = _settings(max_input_chars=500)
    result = ingest_uploaded_file("lecture1.txt", long_notes.encode("utf-8"), settings)
    assert result.source_type == "txt"
    assert result.filename == "lecture1.txt"
    assert result.was_truncated is True
    assert result.char_count <= 500
    assert any("truncated" in w.lower() for w in result.warnings)


def test_ingest_txt_rejects_binary_payload():
    with pytest.raises(DocumentParseError) as exc_info:
        ingest_uploaded_file("fake.txt", b"\x00\x01\x02binary", _settings())
    assert exc_info.value.error_code == "INVALID_TEXT_FILE"


def test_ingest_rejects_unsupported_extension():
    with pytest.raises(UnsupportedFileError):
        ingest_uploaded_file("slides.docx", b"hello", _settings())


def test_ingest_rejects_oversized_file():
    settings = _settings(max_upload_mb=1)
    oversized = b"a" * (1024 * 1024 + 10)
    with pytest.raises(FileTooLargeError):
        ingest_uploaded_file("large.txt", oversized, settings)


def test_ingest_valid_pdf():
    pdf_bytes = _build_pdf_with_text(
        [
            "Lecture 4: Molecular Genetics and Transcription.",
            "RNA polymerase binds to the promoter region and synthesizes mRNA from the DNA template.",
            "In prokaryotes, the lac operon demonstrates inducible gene regulation via a repressor protein.",
        ]
    )
    result = ingest_uploaded_file("genetics.pdf", pdf_bytes, _settings())
    assert result.source_type == "pdf"
    assert result.page_count == 1
    assert "RNA polymerase" in result.extracted_text
    assert result.is_sufficient is True


def test_ingest_rejects_corrupt_pdf():
    with pytest.raises(DocumentParseError) as exc_info:
        ingest_uploaded_file("broken.pdf", b"%PDF-1.4 not really valid", _settings())
    assert exc_info.value.error_code == "CORRUPT_PDF"


def test_ingest_rejects_scanned_pdf_without_text():
    writer = PdfWriter()
    writer.add_blank_page(width=612, height=792)
    buf = BytesIO()
    writer.write(buf)

    with pytest.raises(DocumentParseError) as exc_info:
        ingest_uploaded_file("scanned.pdf", buf.getvalue(), _settings())
    assert exc_info.value.error_code == "NO_EXTRACTABLE_TEXT"


def test_ingest_rejects_encrypted_pdf():
    writer = PdfWriter()
    writer.add_blank_page(width=612, height=792)
    writer.encrypt("secret123")
    buf = BytesIO()
    writer.write(buf)

    with pytest.raises(DocumentParseError) as exc_info:
        ingest_uploaded_file("locked.pdf", buf.getvalue(), _settings())
    assert exc_info.value.error_code == "ENCRYPTED_PDF"
