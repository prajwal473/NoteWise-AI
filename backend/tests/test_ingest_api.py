"""API integration tests for Milestone 1 health and ingestion endpoints."""

from fastapi.testclient import TestClient

from app.main import app
from tests.test_document_parser import _build_pdf_with_text

client = TestClient(app)


def test_health_endpoint():
    response = client.get("/api/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["app_name"] == "NoteWise AI"
    assert isinstance(payload["gemini_configured"], bool)


def test_extract_from_pasted_text():
    notes = (
        "Monetary policy refers to actions taken by a central bank to manage money supply and interest rates. "
        "Expansionary policy lowers interest rates to stimulate aggregate demand, while contractionary policy raises "
        "rates to curb inflation pressures."
    )
    response = client.post("/api/ingest/extract", data={"text": notes})
    assert response.status_code == 200
    payload = response.json()
    assert payload["source_type"] == "paste"
    assert payload["is_sufficient"] is True
    assert "central bank" in payload["extracted_text"]


def test_extract_from_txt_upload():
    notes = (
        "Deadlock occurs when processes wait indefinitely for resources held by one another. "
        "The four Coffman conditions are mutual exclusion, hold and wait, no preemption, and circular wait."
    )
    response = client.post(
        "/api/ingest/extract",
        files={"file": ("os_deadlock.txt", notes.encode("utf-8"), "text/plain")},
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["source_type"] == "txt"
    assert payload["filename"] == "os_deadlock.txt"
    assert payload["is_sufficient"] is True


def test_extract_from_pdf_upload():
    pdf_bytes = _build_pdf_with_text(
        [
            "Paging divides physical memory into fixed-size frames and logical memory into pages.",
            "Page replacement algorithms such as LRU and FIFO decide which frame to evict on a page fault.",
        ]
    )
    response = client.post(
        "/api/ingest/extract",
        files={"file": ("paging.pdf", pdf_bytes, "application/pdf")},
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["source_type"] == "pdf"
    assert payload["page_count"] == 1
    assert "Page replacement" in payload["extracted_text"]


def test_extract_requires_input():
    response = client.post("/api/ingest/extract", data={})
    assert response.status_code == 400
    assert response.json()["error_code"] == "EMPTY_INPUT"


def test_extract_rejects_both_file_and_text():
    response = client.post(
        "/api/ingest/extract",
        data={"text": "Some lecture notes here"},
        files={"file": ("notes.txt", b"Other lecture notes", "text/plain")},
    )
    assert response.status_code == 400
    assert response.json()["error_code"] == "AMBIGUOUS_INPUT"


def test_extract_rejects_invalid_extension():
    response = client.post(
        "/api/ingest/extract",
        files={"file": ("notes.md", b"# Markdown notes", "text/markdown")},
    )
    assert response.status_code == 400
    assert response.json()["error_code"] == "UNSUPPORTED_FILE_TYPE"
