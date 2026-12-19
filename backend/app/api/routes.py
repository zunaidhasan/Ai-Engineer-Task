from datetime import datetime, timezone
from decimal import Decimal
from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import JSONResponse
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, selectinload

from ..core.config import get_settings
from ..core.database import get_db
from ..core.security import (safe_filename, save_upload_stream, stored_path,
                             validate_magic, validate_upload_meta)
from ..extraction.provider import normalize_date, parse_money
from ..models.models import (CrossVerification, Document, DocumentChunk, Invoice, InvoiceLineItem,
                             ManualCorrection, ProcessingHistory, ProcessingJob, ValidationError,
                             DocStatus, JobStatus, JobType)
from ..schemas.schemas import (CorrectionIn, SemanticSearchIn, ValidationRunIn, VerificationRunIn,
                               ExtractedInvoice, LineItemIn)
from ..search.service import keyword_search, semantic_search
from ..validation.engine import detect_duplicate, normalize_invoice_number, validate_invoice
from ..cross_verification.service import compare_pair, find_and_verify, score_candidate
from ..workers.tasks import dispatch

router = APIRouter(prefix="/api/v1")
settings = get_settings()


def _doc_out(d: Document) -> dict:
    invoices = d.invoices
    if d.status == DocStatus.failed:
        extraction_status = "failed"
    elif d.status in (DocStatus.queued, DocStatus.processing):
        extraction_status = "pending"
    elif invoices:
        extraction_status = "extracted"
    else:
        extraction_status = "none"
    statuses = [i.validation_status for i in invoices]
    if "invalid" in statuses:
        validation_status = "invalid"
    elif "warning" in statuses:
        validation_status = "warning"
    elif statuses and all(s == "valid" for s in statuses):
        validation_status = "valid"
    else:
        validation_status = None
    return {"id": d.id, "original_filename": d.original_filename, "file_type": d.file_type,
            "file_extension": d.file_extension, "mime_type": d.mime_type, "file_size": d.file_size,
            "sha256": d.sha256, "status": d.status.value if d.status else None,
            "page_count": d.page_count, "sheet_count": d.sheet_count,
            "document_class": d.document_class, "warnings": d.warnings or [],
            "extraction_status": extraction_status, "validation_status": validation_status,
            "error_message": d.error_message, "created_at": d.created_at.isoformat() if d.created_at else None,
            "updated_at": d.updated_at.isoformat() if d.updated_at else None,
            "invoice_count": len(invoices)}


def _inv_out(i: Invoice) -> dict:
    return {"id": i.id, "document_id": i.document_id, "invoice_number": i.invoice_number,
            "invoice_date": i.invoice_date, "supplier_name": i.supplier_name,
            "customer_name": i.customer_name,
            "subtotal": str(i.subtotal) if i.subtotal is not None else None,
            "tax": str(i.tax) if i.tax is not None else None,
            "total": str(i.total) if i.total is not None else None,
            "currency": i.currency, "confidence": i.confidence or {},
            "source_references": i.source_references or {}, "raw_values": i.raw_values or {},
            "missing_fields": i.missing_fields or [], "requires_manual_review": i.requires_manual_review,
            "validation_status": i.validation_status, "duplicate_status": i.duplicate_status,
            "cross_verification_status": i.cross_verification_status,
            "extraction_provider": i.extraction_provider,
            "line_items": [{"id": li.id, "description": li.description,
                            "quantity": str(li.quantity) if li.quantity is not None else None,
                            "unit_price": str(li.unit_price) if li.unit_price is not None else None,
                            "tax": str(li.tax) if li.tax is not None else None,
                            "amount": str(li.amount) if li.amount is not None else None,
                            "source_reference": li.source_reference or {}} for li in i.line_items],
            "created_at": i.created_at.isoformat() if i.created_at else None}


def _paginate(query, page: int, page_size: int):
    total = query.count()
    items = query.offset((page - 1) * page_size).limit(page_size).all()
    return items, total


MAX_BATCH_FILES = 50


def _parse_amount(raw: str | None, field: str) -> Decimal | None:
    if raw is None or raw == "":
        return None
    try:
        return Decimal(str(raw))
    except Exception:
        raise HTTPException(422, f"{field} must be a decimal number")


async def _ingest(db: Session, background_tasks: BackgroundTasks, file: UploadFile) -> dict:
    fname = safe_filename(file.filename or "unnamed")
    meta_errors = validate_upload_meta(fname, file.content_type)
    if meta_errors:
        return {"filename": fname, "accepted": False, "errors": meta_errors}
    stored = stored_path(settings.storage_path, fname)
    size, sha, head, errors = await save_upload_stream(file, stored, settings.max_upload_bytes)
    if not errors:
        errors = validate_magic(fname, head)
    if errors:
        stored.unlink(missing_ok=True)
        return {"filename": fname, "accepted": False, "errors": errors}
    doc = Document(original_filename=fname, stored_filename=stored.name,
                   file_extension=stored.suffix.lower(), mime_type=file.content_type,
                   file_size=size, sha256=sha, status=DocStatus.queued)
    db.add(doc)
    db.flush()
    job = ProcessingJob(document_id=doc.id, job_type=JobType.document_processing, status=JobStatus.queued)
    db.add(job)
    db.commit()
    transport = dispatch(job.id, doc.id, str(stored), background_tasks)
    return {"filename": fname, "accepted": True, "document_id": doc.id, "job_id": job.id,
            "status": "queued", "transport": transport}


@router.get("/health")
def health(db: Session = Depends(get_db)):
    db_ok = True
    try:
        db.execute(func.count(Document.id))
    except Exception:
        db_ok = False
    return {"status": "ok", "database": "ok" if db_ok else "error",
            "worker_mode": settings.worker_mode, "llm_provider": settings.llm_provider,
            "embedding_provider": settings.embedding_provider, "version": "1.0.0"}


@router.post("/documents/upload", status_code=202)
async def upload_one(background_tasks: BackgroundTasks, db: Session = Depends(get_db),
                     file: UploadFile = File(...)):
    r = await _ingest(db, background_tasks, file)
    if not r["accepted"]:
        raise HTTPException(422, detail={"errors": r["errors"]})
    return r


@router.post("/documents/upload/batch", status_code=202)
async def upload_batch(background_tasks: BackgroundTasks, db: Session = Depends(get_db),
                       files: list[UploadFile] = File(...)):
    if len(files) > MAX_BATCH_FILES:
        raise HTTPException(413, f"Batch too large: {len(files)} files (max {MAX_BATCH_FILES})")
    results = []
    for f in files:  # per-file isolation: one bad file never blocks the batch
        try:
            results.append(await _ingest(db, background_tasks, f))
        except Exception as e:
            results.append({"filename": safe_filename(f.filename or "unnamed"), "accepted": False,
                            "errors": [str(e)]})
    accepted = sum(1 for r in results if r["accepted"])
    return {"results": results, "accepted": accepted, "rejected": len(results) - accepted,
            "partial_success": 0 < accepted < len(results)}


@router.get("/documents")
def list_documents(db: Session = Depends(get_db), page: int = Query(1, ge=1),
                   page_size: int = Query(20, ge=1, le=200), status: str | None = None,
                   file_type: str | None = None, q: str | None = None):
    query = db.query(Document).options(selectinload(Document.invoices))
    if status:
        query = query.filter(Document.status == status)
    if file_type:
        query = query.filter(Document.file_type == file_type)
    if q:
        query = query.filter(or_(Document.original_filename.ilike(f"%{q}%"),
                                 Document.extracted_text.ilike(f"%{q}%")))
    query = query.order_by(Document.created_at.desc())
    items, total = _paginate(query, page, page_size)
    return {"items": [_doc_out(d) for d in items], "total": total, "page": page, "page_size": page_size}


@router.get("/documents/{document_id}")
def get_document(document_id: str, db: Session = Depends(get_db)):
    d = db.get(Document, document_id)
    if not d:
        raise HTTPException(404, "Document not found")
    out = _doc_out(d)
    out["extracted_text"] = d.extracted_text
    out["pages"] = [{"id": p.id, "kind": p.kind, "page_number": p.page_number, "sheet_name": p.sheet_name,
                     "text": p.text, "extraction_method": p.extraction_method, "rows": p.rows} for p in d.pages]
    return out


@router.get("/documents/{document_id}/history")
def document_history(document_id: str, db: Session = Depends(get_db)):
    """Processing + correction audit trail for a document (incl. archived artifacts on retry)."""
    d = db.get(Document, document_id)
    if not d:
        raise HTTPException(404, "Document not found")
    rows = (db.query(ProcessingHistory).filter(ProcessingHistory.document_id == document_id)
            .order_by(ProcessingHistory.created_at.asc()).all())
    return {"document_id": document_id, "history": [
        {"id": h.id, "job_id": h.job_id, "event": h.event, "detail": h.detail,
         "created_at": h.created_at.isoformat() if h.created_at else None} for h in rows]}


@router.get("/documents/{document_id}/status")
def doc_status(document_id: str, db: Session = Depends(get_db)):
    d = db.get(Document, document_id)
    if not d:
        raise HTTPException(404, "Document not found")
    jobs = [{"id": j.id, "status": j.status.value, "attempt": j.attempt,
             "duration_seconds": j.duration_seconds, "error_message": j.error_message} for j in d.jobs]
    return {"document_id": d.id, "status": d.status.value, "jobs": jobs}


@router.get("/documents/{document_id}/results")
def doc_results(document_id: str, db: Session = Depends(get_db)):
    d = db.get(Document, document_id)
    if not d:
        raise HTTPException(404, "Document not found")
    return {"document": _doc_out(d), "extracted_text": d.extracted_text,
            "invoices": [_inv_out(i) for i in d.invoices],
            "pages": [{"page_number": p.page_number, "sheet_name": p.sheet_name, "kind": p.kind,
                       "extraction_method": p.extraction_method, "text": (p.text or "")[:5000]} for p in d.pages]}


@router.delete("/documents/{document_id}")
def delete_document(document_id: str, db: Session = Depends(get_db)):
    d = db.get(Document, document_id)
    if not d:
        raise HTTPException(404, "Document not found")
    if d.stored_filename:
        p = settings.storage_path / d.stored_filename
        try:
            if p.exists():
                p.unlink()
        except Exception:
            pass
    # explicit dependency cleanup (FKs are not cascaded on every engine)
    db.query(CrossVerification).filter(or_(CrossVerification.document_a_id == document_id,
                                           CrossVerification.document_b_id == document_id)).delete(
        synchronize_session=False)
    db.query(ValidationError).filter(ValidationError.document_id == document_id).delete(
        synchronize_session=False)
    db.query(ProcessingHistory).filter(ProcessingHistory.document_id == document_id).delete(
        synchronize_session=False)
    db.flush()
    db.delete(d)
    db.commit()
    return {"deleted": True, "document_id": document_id}


@router.get("/invoices")
def list_invoices(db: Session = Depends(get_db), page: int = Query(1, ge=1),
                  page_size: int = Query(20, ge=1, le=200), supplier: str | None = None,
                  validation_status: str | None = None, manual_review: bool | None = None,
                  duplicate_status: str | None = None,
                  date_from: str | None = None, date_to: str | None = None,
                  min_total: str | None = None, max_total: str | None = None):
    query = db.query(Invoice)
    if supplier:
        query = query.filter(Invoice.supplier_name.ilike(f"%{supplier}%"))
    if validation_status:
        query = query.filter(Invoice.validation_status == validation_status)
    if duplicate_status:
        query = query.filter(Invoice.duplicate_status == duplicate_status)
    if manual_review is not None:
        query = query.filter(Invoice.requires_manual_review == manual_review)
    if date_from:
        query = query.filter(Invoice.invoice_date >= date_from)
    if date_to:
        query = query.filter(Invoice.invoice_date <= date_to)
    lo, hi = _parse_amount(min_total, "min_total"), _parse_amount(max_total, "max_total")
    if lo is not None:
        query = query.filter(Invoice.total >= lo)
    if hi is not None:
        query = query.filter(Invoice.total <= hi)
    query = query.order_by(Invoice.created_at.desc())
    items, total = _paginate(query, page, page_size)
    return {"items": [_inv_out(i) for i in items], "total": total, "page": page, "page_size": page_size}


@router.get("/invoices/{invoice_id}")
def get_invoice(invoice_id: str, db: Session = Depends(get_db)):
    i = db.get(Invoice, invoice_id)
    if not i:
        raise HTTPException(404, "Invoice not found")
    out = _inv_out(i)
    out["corrections"] = [{"id": c.id, "field": c.field, "original_value": c.original_value,
                           "corrected_value": c.corrected_value, "corrected_by": c.corrected_by,
                           "note": c.note, "created_at": c.created_at.isoformat() if c.created_at else None}
                          for c in i.corrections]
    return out


def _recompute_invoice_validation(db: Session, inv: Invoice) -> None:
    """Re-run deterministic validation + duplicate checks and sync review flags."""
    db.flush()
    tol = Decimal(settings.money_tolerance)
    ext = _to_extracted(inv)
    errors = validate_invoice(ext, tol)
    others = db.query(Invoice).filter(Invoice.id != inv.id).all()
    dup_status, dup_matches = detect_duplicate(ext, [_to_extracted(o) for o in others])
    db.query(ValidationError).filter(ValidationError.invoice_id == inv.id).delete(
        synchronize_session=False)
    for e in errors:
        db.add(ValidationError(invoice_id=inv.id, document_id=inv.document_id, **e))
    if dup_matches:
        db.add(ValidationError(
            invoice_id=inv.id, document_id=inv.document_id, rule="duplicate",
            field="invoice_number", severity="error" if dup_status == "confirmed" else "warning",
            message=f"Duplicate status={dup_status}: {dup_matches}", actual=str(dup_matches),
        ))
    has_error = any(e["severity"] == "error" for e in errors)
    inv.validation_status = "invalid" if has_error else ("warning" if errors else "valid")
    inv.duplicate_status = dup_status
    inv.missing_fields = [f for f in ("invoice_number", "invoice_date", "supplier_name", "subtotal",
                                      "tax", "total", "currency") if getattr(inv, f) is None]
    inv.requires_manual_review = bool(inv.missing_fields or errors or dup_status != "none")


@router.patch("/invoices/{invoice_id}")
def correct_invoice(invoice_id: str, body: CorrectionIn, db: Session = Depends(get_db)):
    inv = db.get(Invoice, invoice_id)
    if not inv:
        raise HTTPException(404, "Invoice not found")
    allowed = {"invoice_number", "invoice_date", "supplier_name", "customer_name",
               "subtotal", "tax", "total", "currency"}
    MONEY_FIELDS = {"subtotal", "tax", "total"}
    for field, value in (body.fields or {}).items():
        if field not in allowed:
            continue
        original = getattr(inv, field)
        if field in MONEY_FIELDS:
            if value is None or value == "":
                new_val = None
            else:
                new_val = parse_money(value)
                if new_val is None:
                    raise HTTPException(422, f"Invalid monetary value for '{field}': {value!r}")
        elif field == "invoice_date":
            new_val = normalize_date(value) if value else None
            if value and new_val is None:
                raise HTTPException(422, f"Unrecognised invoice date: {value!r} (use YYYY-MM-DD or DD Mon YYYY)")
        else:
            new_val = value
        # skip no-op corrections so the audit trail only contains real changes
        same = (original == new_val) if not isinstance(original, Decimal) else (
            new_val is not None and original == new_val)
        if same or (original is None and new_val in (None, "")):
            continue
        db.add(ManualCorrection(invoice_id=inv.id, field=field,
                                original_value=str(original) if original is not None else None,
                                corrected_value=str(new_val) if new_val is not None else None,
                                corrected_by=body.corrected_by, note=body.note))
        setattr(inv, field, new_val)
        if field == "invoice_number":
            inv.invoice_number_normalized = normalize_invoice_number(new_val)
    if body.line_items is not None:
        by_id = {existing.id: existing for existing in inv.line_items}
        for li in body.line_items:
            target = by_id.get(li.id) if li.id else None
            if target is None and not li.id:
                for existing in inv.line_items:
                    if existing.description == li.description:
                        target = existing
                        break
            if target:
                if (target.description, target.quantity, target.unit_price, target.tax, target.amount) == (
                        li.description, li.quantity, li.unit_price, li.tax, li.amount):
                    continue  # unchanged line item: no audit noise
                db.add(ManualCorrection(
                    invoice_id=inv.id,
                    field=f"line_item:{li.description or target.description}",
                    line_item_id=target.id,
                    original_value={
                        "description": target.description,
                        "quantity": str(target.quantity) if target.quantity is not None else None,
                        "unit_price": str(target.unit_price) if target.unit_price is not None else None,
                        "tax": str(target.tax) if target.tax is not None else None,
                        "amount": str(target.amount) if target.amount is not None else None,
                    },
                    corrected_value={
                        "description": li.description,
                        "quantity": str(li.quantity) if li.quantity is not None else None,
                        "unit_price": str(li.unit_price) if li.unit_price is not None else None,
                        "tax": str(li.tax) if li.tax is not None else None,
                        "amount": str(li.amount) if li.amount is not None else None,
                    },
                    corrected_by=body.corrected_by,
                    note=body.note,
                ))
                target.description = li.description
                target.quantity, target.unit_price = li.quantity, li.unit_price
                target.tax, target.amount = li.tax, li.amount
            else:
                new_li = InvoiceLineItem(invoice_id=inv.id, description=li.description, quantity=li.quantity,
                                         unit_price=li.unit_price, tax=li.tax, amount=li.amount)
                db.add(new_li)
                db.flush()
                db.add(ManualCorrection(
                    invoice_id=inv.id,
                    field=f"line_item:{li.description}",
                    line_item_id=new_li.id,
                    original_value=None,
                    corrected_value={
                        "description": li.description,
                        "quantity": str(li.quantity) if li.quantity is not None else None,
                        "unit_price": str(li.unit_price) if li.unit_price is not None else None,
                        "tax": str(li.tax) if li.tax is not None else None,
                        "amount": str(li.amount) if li.amount is not None else None,
                    },
                    corrected_by=body.corrected_by,
                    note=body.note,
                ))
    inv.updated_at = datetime.now(timezone.utc)
    _recompute_invoice_validation(db, inv)
    db.commit()
    db.refresh(inv)
    return _inv_out(inv)


@router.get("/invoices/{invoice_id}/validation")
def invoice_validation(invoice_id: str, db: Session = Depends(get_db)):
    inv = db.get(Invoice, invoice_id)
    if not inv:
        raise HTTPException(404, "Invoice not found")
    return {"invoice_id": inv.id, "validation_status": inv.validation_status,
            "duplicate_status": inv.duplicate_status, "requires_manual_review": inv.requires_manual_review,
            "errors": [{"rule": e.rule, "field": e.field, "severity": e.severity, "message": e.message,
                        "expected": e.expected, "actual": e.actual} for e in inv.validation_errors]}


@router.post("/validation/run")
def run_validation(body: ValidationRunIn, db: Session = Depends(get_db)):
    query = db.query(Invoice)
    if body.invoice_id:
        query = query.filter(Invoice.id == body.invoice_id)
    if body.document_id:
        query = query.filter(Invoice.document_id == body.document_id)
    count = 0
    for inv in query.all():
        _recompute_invoice_validation(db, inv)
        count += 1
    db.commit()
    return {"validated": count}


def _to_extracted(inv: Invoice) -> ExtractedInvoice:
    return ExtractedInvoice(invoice_number=inv.invoice_number, invoice_date=inv.invoice_date,
                            supplier_name=inv.supplier_name, customer_name=inv.customer_name,
                            subtotal=inv.subtotal, tax=inv.tax, total=inv.total, currency=inv.currency,
                            line_items=[LineItemIn(description=l.description, quantity=l.quantity,
                                                   unit_price=l.unit_price, tax=l.tax, amount=l.amount)
                                        for l in inv.line_items])


@router.post("/verification/run")
def run_verification(body: VerificationRunIn, db: Session = Depends(get_db)):
    tol = Decimal(settings.money_tolerance)
    doc_a = db.get(Document, body.document_a_id)
    if not doc_a:
        raise HTTPException(404, "Document A not found")
    a_invs = db.query(Invoice).filter(Invoice.document_id == body.document_a_id).all()
    if not a_invs:
        raise HTTPException(404, "No invoices found for document_a")
    results = []
    if body.document_b_id:
        doc_b = db.get(Document, body.document_b_id)
        if not doc_b:
            raise HTTPException(404, "Document B not found")
        b_invs = db.query(Invoice).filter(Invoice.document_id == body.document_b_id).all()
        for a in a_invs:
            a_ext = _to_extracted(a)
            best = None  # (rank_tuple, score, basis, b, compare_result)
            for b in b_invs:
                b_ext = _to_extracted(b)
                sc, sc_basis = score_candidate(a_ext, b_ext)
                r = compare_pair(a_ext, b_ext, tol)
                rank = (sc, 1 if r["verification_status"] == "match" else 0)
                if best is None or rank > best[0]:
                    best = (rank, sc, sc_basis, b, r)
                    if r["verification_status"] == "match" and sc >= 1.0:
                        break
            if best is None:
                rec = CrossVerification(document_a_id=body.document_a_id, invoice_a_id=a.id,
                                        document_b_id=body.document_b_id, verification_status="missing_record",
                                        field_comparisons=[], requires_manual_review=True,
                                        match_basis="No invoice records in document_b")
                db.add(rec); db.flush(); results.append(_verif_out(rec, a, None))
            else:
                _rank, sc, sc_basis, b, r = best
                basis = "; ".join(sc_basis) if sc_basis else "explicit document pair selected by user"
                rec = CrossVerification(document_a_id=body.document_a_id, invoice_a_id=a.id,
                                        document_b_id=body.document_b_id, invoice_b_id=b.id,
                                        verification_status=r["verification_status"],
                                        field_comparisons=r["field_comparisons"],
                                        requires_manual_review=r["requires_manual_review"],
                                        match_score=sc,
                                        match_basis=basis)
                db.add(rec); db.flush()
                a.cross_verification_status = r["verification_status"]
                results.append(_verif_out(rec, a, b))
    else:
        # auto-match: search all other documents' invoices as candidates
        others = db.query(Invoice).filter(Invoice.document_id != body.document_a_id).all()
        cand_ext = [_to_extracted(o) for o in others]
        for a in a_invs:
            r = find_and_verify(_to_extracted(a), cand_ext, tol)
            b = others[r["candidate_index"]] if r.get("candidate_index") is not None else None
            rec = CrossVerification(document_a_id=body.document_a_id, invoice_a_id=a.id,
                                    document_b_id=b.document_id if b else None,
                                    invoice_b_id=b.id if b else None,
                                    verification_status=r["verification_status"],
                                    field_comparisons=r["field_comparisons"],
                                    requires_manual_review=r["requires_manual_review"],
                                    match_score=r.get("match_score"), match_basis=r.get("match_basis", ""))
            db.add(rec); db.flush()
            a.cross_verification_status = r["verification_status"]
            results.append(_verif_out(rec, a, b))
    db.commit()
    return {"results": results, "count": len(results)}


def _verif_out(rec: CrossVerification, a=None, b=None) -> dict:
    return {"id": rec.id, "document_a_id": rec.document_a_id, "invoice_a_id": rec.invoice_a_id,
            "document_b_id": rec.document_b_id, "invoice_b_id": rec.invoice_b_id,
            "invoice_number_a": a.invoice_number if a else None,
            "invoice_number_b": b.invoice_number if b else None,
            "verification_status": rec.verification_status, "match_score": rec.match_score,
            "match_basis": rec.match_basis, "field_comparisons": rec.field_comparisons or [],
            "requires_manual_review": rec.requires_manual_review,
            "created_at": rec.created_at.isoformat() if rec.created_at else None}


@router.get("/verification/results")
def verification_results(db: Session = Depends(get_db), page: int = Query(1, ge=1),
                         page_size: int = Query(20, ge=1, le=200)):
    query = db.query(CrossVerification).order_by(CrossVerification.created_at.desc())
    items, total = _paginate(query, page, page_size)
    inv_ids = {i for r in items for i in (r.invoice_a_id, r.invoice_b_id) if i}
    inv_map = ({inv.id: inv for inv in db.query(Invoice).filter(Invoice.id.in_(inv_ids)).all()}
               if inv_ids else {})
    return {"items": [_verif_out(r, inv_map.get(r.invoice_a_id), inv_map.get(r.invoice_b_id)) for r in items],
            "total": total, "page": page, "page_size": page_size}


@router.get("/search")
def search(q: str = Query(""), limit: int = Query(20, ge=1, le=100), supplier: str | None = None,
           file_type: str | None = None, status: str | None = None,
           date_from: str | None = None, date_to: str | None = None,
           min_total: str | None = None, max_total: str | None = None,
           db: Session = Depends(get_db)):
    _parse_amount(min_total, "min_total")
    _parse_amount(max_total, "max_total")
    return {"results": keyword_search(db, q, limit, supplier, file_type, status,
                                      date_from, date_to, min_total, max_total), "query": q}


@router.post("/search/semantic")
def semantic(body: SemanticSearchIn, db: Session = Depends(get_db)):
    return {"results": semantic_search(db, body.query, body.limit, body.supplier, body.doc_type,
                                       body.status, body.date_from, body.date_to,
                                       body.min_total, body.max_total),
            "query": body.query, "embedding_provider": settings.embedding_provider}


@router.get("/jobs")
def list_jobs(db: Session = Depends(get_db), page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=200),
              status: str | None = None):
    query = db.query(ProcessingJob).options(selectinload(ProcessingJob.document))
    if status:
        query = query.filter(ProcessingJob.status == status)
    query = query.order_by(ProcessingJob.created_at.desc())
    items, total = _paginate(query, page, page_size)
    return {"items": [{"id": j.id, "document_id": j.document_id,
                       "filename": j.document.original_filename if j.document else None,
                       "job_type": j.job_type.value,
                       "status": j.status.value, "attempt": j.attempt,
                       "duration_seconds": j.duration_seconds, "error_message": j.error_message,
                       "created_at": j.created_at.isoformat() if j.created_at else None} for j in items],
            "total": total, "page": page, "page_size": page_size}


@router.get("/jobs/{job_id}")
def get_job(job_id: str, db: Session = Depends(get_db)):
    j = db.get(ProcessingJob, job_id)
    if not j:
        raise HTTPException(404, "Job not found")
    return {"id": j.id, "document_id": j.document_id, "status": j.status.value, "attempt": j.attempt,
            "duration_seconds": j.duration_seconds, "error_message": j.error_message}


@router.post("/jobs/{job_id}/retry", status_code=202)
def retry_job(job_id: str, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    old = db.get(ProcessingJob, job_id)
    if not old:
        raise HTTPException(404, "Job not found")
    doc = db.get(Document, old.document_id) if old.document_id else None
    if not doc or not doc.stored_filename:
        raise HTTPException(422, "Source document/file no longer available")
    job = ProcessingJob(document_id=doc.id, job_type=JobType.document_processing,
                        status=JobStatus.queued, attempt=old.attempt + 1)
    db.add(job)
    db.commit()
    dispatch(job.id, doc.id, str(settings.storage_path / doc.stored_filename), background_tasks)
    return {"job_id": job.id, "document_id": doc.id, "status": "queued", "attempt": job.attempt}


@router.get("/dashboard/stats")
def dashboard_stats(db: Session = Depends(get_db)):
    total_docs = db.query(func.count(Document.id)).scalar() or 0
    processed = db.query(func.count(Document.id)).filter(
        Document.status.in_([DocStatus.completed, DocStatus.partial])).scalar() or 0
    pending = db.query(func.count(Document.id)).filter(
        Document.status.in_([DocStatus.queued, DocStatus.processing])).scalar() or 0
    failed = db.query(func.count(Document.id)).filter(Document.status == DocStatus.failed).scalar() or 0
    invoices = db.query(func.count(Invoice.id)).scalar() or 0
    issues = db.query(func.count(ValidationError.id)).scalar() or 0
    dups = db.query(func.count(Invoice.id)).filter(Invoice.duplicate_status != "none").scalar() or 0
    recent_docs = db.query(Document).order_by(Document.created_at.desc()).limit(8).all()
    recent_alerts = db.query(ValidationError).order_by(ValidationError.created_at.desc()).limit(8).all()
    activity = (db.query(func.date(ProcessingJob.created_at).label("day"), func.count(ProcessingJob.id))
                .group_by(func.date(ProcessingJob.created_at)).order_by("day").all())
    by_type = db.query(Document.file_type, func.count(Document.id)).group_by(Document.file_type).all()
    return {"total_documents": total_docs, "processed_documents": processed, "pending_documents": pending,
            "failed_documents": failed, "extracted_invoices": invoices, "validation_issues": issues,
            "duplicate_invoices": dups,
            "success_rate": round(100 * processed / total_docs, 1) if total_docs else 0,
            "recent_uploads": [_doc_out(d) for d in recent_docs],
            "recent_alerts": [{"id": e.id, "invoice_id": e.invoice_id, "rule": e.rule, "field": e.field,
                               "severity": e.severity, "message": e.message} for e in recent_alerts],
            "activity": [{"date": str(a[0]), "jobs": a[1]} for a in activity],
            "by_type": [{"type": t or "unknown", "count": c} for t, c in by_type]}
