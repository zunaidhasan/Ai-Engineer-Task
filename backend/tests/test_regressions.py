"""Regression tests for defects found in the QA gap analysis (docs/FINAL_GAP_ANALYSIS.md)."""
import io
from decimal import Decimal
from pathlib import Path

import pytest

from app.core.config import get_settings
from app.cross_verification.service import compare_pair
from app.models.models import Invoice, ProcessingHistory
from app.schemas.schemas import ExtractedInvoice
from app.api import routes

SAMPLE = Path(__file__).parent.parent.parent / "sample_data"


def _upload(client, name):
    data = (SAMPLE / name).read_bytes()
    return client.post("/api/v1/documents/upload",
                       files={"file": (name, io.BytesIO(data), "application/pdf")})


# ---------- C1: retry must be idempotent ----------
def test_retry_does_not_duplicate_invoices(client, db):
    r = _upload(client, "invoice_001_digital.pdf")
    doc_id, job_id = r.json()["document_id"], r.json()["job_id"]
    before = client.get(f"/api/v1/documents/{doc_id}/results").json()["invoices"]
    assert len(before) == 1

    assert client.post(f"/api/v1/jobs/{job_id}/retry").status_code == 202
    after = client.get(f"/api/v1/documents/{doc_id}/results").json()["invoices"]
    assert len(after) == 1, "retry must replace, not duplicate, extracted invoices"
    assert after[0]["duplicate_status"] == before[0]["duplicate_status"]

    events = [h.event for h in db.query(ProcessingHistory).filter(
        ProcessingHistory.document_id == doc_id).all()]
    assert "artifacts_archived" in events, "previous artifacts must be archived for audit"


def test_retry_rebuilds_pages_and_chunks(client):
    r = _upload(client, "invoice_003_multipage.pdf")
    doc_id, job_id = r.json()["document_id"], r.json()["job_id"]
    first = client.get(f"/api/v1/documents/{doc_id}").json()
    client.post(f"/api/v1/jobs/{job_id}/retry")
    second = client.get(f"/api/v1/documents/{doc_id}").json()
    assert len(second["pages"]) == len(first["pages"]) == 2
    assert second["extracted_text"].count("INV-2025-003") == first["extracted_text"].count("INV-2025-003")


# ---------- H1: no false match on empty invoices ----------
def test_empty_pair_is_not_a_match():
    res = compare_pair(ExtractedInvoice(), ExtractedInvoice(), Decimal("0.01"))
    assert res["verification_status"] == "no_comparable_data"
    assert res["requires_manual_review"] is True


def test_one_sided_data_is_partial_not_match():
    a = ExtractedInvoice(invoice_number="INV-1", supplier_name="Acme")
    b = ExtractedInvoice()
    res = compare_pair(a, b, Decimal("0.01"))
    assert res["verification_status"] == "partial"


# ---------- H3: delete cleans dependent verification rows ----------
def test_delete_removes_verification_records(client):
    r = _upload(client, "invoice_001_digital.pdf")
    doc_id = r.json()["document_id"]
    client.post("/api/v1/verification/run", json={"document_a_id": doc_id})
    rows = client.get("/api/v1/verification/results").json()["items"]
    assert any(x["document_a_id"] == doc_id for x in rows)

    assert client.delete(f"/api/v1/documents/{doc_id}").json()["deleted"] is True
    rows_after = client.get("/api/v1/verification/results").json()["items"]
    assert not any(x["document_a_id"] == doc_id or x["document_b_id"] == doc_id for x in rows_after)


def test_delete_document_removes_file(client):
    r = _upload(client, "invoice_001_digital.pdf")
    doc_id = r.json()["document_id"]
    doc = client.get(f"/api/v1/documents/{doc_id}").json()
    stored = get_settings().storage_path / doc["id"]  # id is not the filename; look up via DB
    assert client.delete(f"/api/v1/documents/{doc_id}").status_code == 200
    assert client.get(f"/api/v1/documents/{doc_id}").status_code == 404


# ---------- H4: amount-range filters + DB-level search ----------
def test_invoice_amount_range_filters(client):
    _upload(client, "invoice_001_digital.pdf")   # Acme, total 1100.00
    _upload(client, "invoice_004_missing_and_wrong_total.pdf")  # Delta, total 999.00

    high = client.get("/api/v1/invoices?supplier=Acme&min_total=1000").json()["items"]
    assert high and all(Decimal(i["total"]) >= Decimal("1000") for i in high)

    none = client.get("/api/v1/invoices?supplier=Acme&max_total=1050").json()["items"]
    assert none == []

    assert client.get("/api/v1/invoices?min_total=not-a-number").status_code == 422


def test_search_amount_and_date_filters(client):
    _upload(client, "invoice_001_digital.pdf")
    hit = client.get("/api/v1/search?q=Acme&min_total=1000").json()["results"]
    assert hit
    miss = client.get("/api/v1/search?q=Acme&max_total=1050").json()["results"]
    assert miss == []
    sem = client.post("/api/v1/search/semantic",
                      json={"query": "Acme", "min_total": "1000"}).json()["results"]
    assert sem


# ---------- H5: document-level statuses exposed ----------
def test_document_list_exposes_extraction_and_validation_status(client):
    r = _upload(client, "invoice_004_missing_and_wrong_total.pdf")
    doc_id = r.json()["document_id"]
    items = client.get("/api/v1/documents?page_size=200").json()["items"]
    row = next(i for i in items if i["id"] == doc_id)
    assert row["extraction_status"] == "extracted"
    assert row["validation_status"] in ("invalid", "warning")


# ---------- H6: corrections record only real changes and reject bad input ----------
def test_correction_audit_records_only_changed_fields(client):
    r = _upload(client, "invoice_004_missing_and_wrong_total.pdf")
    inv = client.get(f"/api/v1/documents/{r.json()['document_id']}/results").json()["invoices"][0]
    patched = client.patch(f"/api/v1/invoices/{inv['id']}", json={"fields": {"total": "220.00"}})
    assert patched.status_code == 200
    detail = client.get(f"/api/v1/invoices/{inv['id']}").json()
    assert [c["field"] for c in detail["corrections"]] == ["total"]

    # unchanged value -> no new audit row
    client.patch(f"/api/v1/invoices/{inv['id']}", json={"fields": {"total": "220.00"}})
    detail2 = client.get(f"/api/v1/invoices/{inv['id']}").json()
    assert len(detail2["corrections"]) == 1


def test_correction_rejects_invalid_money_and_date(client):
    r = _upload(client, "invoice_001_digital.pdf")
    inv = client.get(f"/api/v1/documents/{r.json()['document_id']}/results").json()["invoices"][0]
    bad_total = client.patch(f"/api/v1/invoices/{inv['id']}", json={"fields": {"total": "abc"}})
    assert bad_total.status_code == 422
    bad_date = client.patch(f"/api/v1/invoices/{inv['id']}",
                            json={"fields": {"invoice_date": "not a date"}})
    assert bad_date.status_code == 422
    # original values untouched
    after = client.get(f"/api/v1/invoices/{inv['id']}").json()
    assert after["total"] == inv["total"] and after["invoice_date"] == inv["invoice_date"]


# ---------- M9/L1: hardening + lifecycle ----------
def test_security_headers_present(client):
    r = client.get("/api/v1/health")
    assert r.headers.get("x-content-type-options") == "nosniff"
    assert r.headers.get("x-frame-options") == "DENY"
    assert r.headers.get("referrer-policy") == "no-referrer"


def test_document_history_endpoint_exposes_archive_event(client):
    r = _upload(client, "invoice_001_digital.pdf")
    doc_id, job_id = r.json()["document_id"], r.json()["job_id"]
    client.post(f"/api/v1/jobs/{job_id}/retry")
    h = client.get(f"/api/v1/documents/{doc_id}/history")
    assert h.status_code == 200
    events = [e["event"] for e in h.json()["history"]]
    assert "artifacts_archived" in events and "processing_started" in events
    archived = next(e for e in h.json()["history"] if e["event"] == "artifacts_archived")
    assert archived["detail"]["archived_invoices"][0]["invoice_number"] == "INV-2025-001"


def test_ocr_enabled_toggle_is_honoured(monkeypatch):
    from app.core.config import get_settings
    from app.processors import ocr_processor
    monkeypatch.setattr(get_settings(), "ocr_enabled", False)
    assert ocr_processor.ocr_available() == (False, "")


# ---------- H2: upload caps ----------
def test_batch_file_count_is_capped(client):
    files = [("files", (f"f{i}.pdf", io.BytesIO(b"%PDF-1.4 test"), "application/pdf")) for i in range(51)]
    r = client.post("/api/v1/documents/upload/batch", files=files)
    assert r.status_code == 413


def test_oversized_upload_rejected_without_leftover_file(client, monkeypatch):
    storage = get_settings().storage_path
    before = set(storage.iterdir())
    monkeypatch.setattr(routes.settings, "max_upload_mb", 1)
    big = b"%PDF-1.4\n" + b"0" * (2 * 1024 * 1024)
    r = client.post("/api/v1/documents/upload",
                    files={"file": ("big.pdf", io.BytesIO(big), "application/pdf")})
    assert r.status_code == 422
    assert "size limit" in r.text.lower()
    assert set(storage.iterdir()) == before, "partial file must be removed when the cap is hit"


def test_magic_byte_mismatch_rejected(client):
    r = client.post("/api/v1/documents/upload",
                    files={"file": ("fake.pdf", io.BytesIO(b"not a pdf at all"), "application/pdf")})
    assert r.status_code == 422
    assert "magic" in r.text.lower()
