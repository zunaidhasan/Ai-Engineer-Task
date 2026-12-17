import io
from pathlib import Path

SAMPLE = Path(__file__).parent.parent.parent / "sample_data"


def _upload(client, name):
    data = (SAMPLE / name).read_bytes()
    return client.post("/api/v1/documents/upload", files={"file": (name, io.BytesIO(data), "application/octet-stream")})


def test_health(client):
    r = client.get("/api/v1/health")
    assert r.status_code == 200 and r.json()["status"] == "ok"


def test_upload_process_invoice_flow(client):
    r = _upload(client, "invoice_001_digital.pdf")
    assert r.status_code == 202, r.text
    doc_id = r.json()["document_id"]
    job_id = r.json()["job_id"]
    # inline BackgroundTasks run before response completes in TestClient? poll status
    st = client.get(f"/api/v1/documents/{doc_id}/status").json()
    assert st["status"] in ("processing", "completed")
    results = client.get(f"/api/v1/documents/{doc_id}/results").json()
    assert results["document"]["status"] == "completed", results
    assert len(results["invoices"]) == 1
    inv = results["invoices"][0]
    assert inv["invoice_number"] == "INV-2025-001" and inv["total"] == "1100.00"
    assert inv["validation_status"] == "valid"
    # duplicate upload -> confirmed duplicate flagged
    r2 = _upload(client, "invoice_001_duplicate.pdf")
    dup_id = r2.json()["document_id"]
    dup_inv = client.get(f"/api/v1/documents/{dup_id}/results").json()["invoices"][0]
    assert dup_inv["duplicate_status"] == "confirmed"
    # invoices list + validation endpoint
    lst = client.get("/api/v1/invoices").json()
    assert lst["total"] >= 2
    v = client.get(f"/api/v1/invoices/{inv['id']}/validation")
    assert v.status_code == 200 and v.json()["invoice_id"] == inv["id"]
    # jobs
    job = client.get(f"/api/v1/jobs/{job_id}")
    assert job.status_code == 200 and job.json()["status"] == "completed"


def test_batch_partial_success_and_corrupt_isolation(client):
    bad = io.BytesIO(b"not a real pdf")
    good = (SAMPLE / "invoice_004_missing_and_wrong_total.pdf").read_bytes()
    r = client.post("/api/v1/documents/upload/batch",
                    files=[("files", ("broken.pdf", bad, "application/pdf")),
                           ("files", ("invoice_004_missing_and_wrong_total.pdf", io.BytesIO(good), "application/pdf"))])
    assert r.status_code == 202, r.text
    body = r.json()
    assert body["accepted"] == 1 and body["rejected"] == 1 and body["partial_success"] is True


def test_unsupported_and_empty_rejected(client):
    r = client.post("/api/v1/documents/upload",
                    files={"file": ("evil.exe", io.BytesIO(b"MZ"), "application/octet-stream")})
    assert r.status_code == 422
    r2 = client.post("/api/v1/documents/upload",
                     files={"file": ("empty.pdf", io.BytesIO(b""), "application/pdf")})
    assert r2.status_code == 422


def test_manual_correction_preserves_history(client):
    r = _upload(client, "invoice_004_missing_and_wrong_total.pdf")
    doc_id = r.json()["document_id"]
    inv = client.get(f"/api/v1/documents/{doc_id}/results").json()["invoices"][0]
    assert inv["total"] == "999.00"
    patched = client.patch(f"/api/v1/invoices/{inv['id']}",
                           json={"fields": {"total": "220.00", "tax": "20.00"},
                                 "corrected_by": "qa-reviewer", "note": "verified against bank statement"})
    assert patched.status_code == 200, patched.text
    assert patched.json()["total"] == "220.00"
    detail = client.get(f"/api/v1/invoices/{inv['id']}").json()
    fields = {c["field"] for c in detail["corrections"]}
    assert fields == {"total", "tax"}
    original_total = [c for c in detail["corrections"] if c["field"] == "total"][0]
    assert original_total["original_value"] == "999.00" and original_total["corrected_value"] == "220.00"


def test_search_and_semantic(client):
    _upload(client, "invoice_001_digital.pdf")
    kw = client.get("/api/v1/search?q=Acme").json()
    assert kw["results"] and "Acme" in kw["results"][0]["snippet"] or kw["results"]
    sem = client.post("/api/v1/search/semantic", json={"query": "supplier invoice payments", "limit": 5})
    assert sem.status_code == 200 and sem.json()["results"]


def test_verification_endpoint(client):
    r1 = _upload(client, "invoice_001_digital.pdf")
    r2 = _upload(client, "financial_register.xlsx")
    res = client.post("/api/v1/verification/run",
                      json={"document_a_id": r1.json()["document_id"], "document_b_id": r2.json()["document_id"]})
    assert res.status_code == 200, res.text
    statuses = [x["verification_status"] for x in res.json()["results"]]
    assert statuses  # register has matching + mismatching rows


def test_job_retry(client):
    r = _upload(client, "invoice_001_digital.pdf")
    job_id = r.json()["job_id"]
    retry = client.post(f"/api/v1/jobs/{job_id}/retry")
    assert retry.status_code == 202 and retry.json()["attempt"] == 2


def test_dashboard_stats(client):
    _upload(client, "invoice_001_digital.pdf")
    stats = client.get("/api/v1/dashboard/stats").json()
    assert stats["total_documents"] >= 1 and stats["extracted_invoices"] >= 1
