"""End-to-end pipeline: processor -> extraction -> invoices -> validation -> chunks/history.
Single function used by both the inline BackgroundTasks transport and the Celery task."""
import hashlib
import time
import traceback
from decimal import Decimal
from pathlib import Path

from sqlalchemy.orm import Session

from ..core.config import get_settings
from ..extraction.provider import embed_text, extract_invoice
from ..extraction.spreadsheet import invoices_from_spreadsheet
from ..models.models import (Document, DocumentPage, DocumentChunk, Invoice, InvoiceLineItem,
                             ProcessingHistory, ProcessingJob, ValidationError, DocStatus, JobStatus)
from ..processors import get_processor
from ..schemas.schemas import ExtractedInvoice
from ..validation.engine import validate_invoice, detect_duplicate, normalize_invoice_number


def _history(db, doc_id, job_id, event, detail=None):
    db.add(ProcessingHistory(document_id=doc_id, job_id=job_id, event=event, detail=detail or {}))


def _persist_invoice(db, doc: Document, inv: ExtractedInvoice, provider: str,
                     existing: list[ExtractedInvoice]) -> Invoice:
    tol = Decimal(get_settings().money_tolerance)
    errors = validate_invoice(inv, tol)
    dup_status, dup_matches = detect_duplicate(inv, existing)
    has_error = any(e["severity"] == "error" for e in errors)
    inv.requires_manual_review = bool(inv.requires_manual_review or has_error or dup_status != "none")
    db_inv = Invoice(
        document_id=doc.id,
        invoice_number=inv.invoice_number,
        invoice_number_normalized=normalize_invoice_number(inv.invoice_number),
        invoice_date=inv.invoice_date, supplier_name=inv.supplier_name, customer_name=inv.customer_name,
        subtotal=inv.subtotal, tax=inv.tax, total=inv.total, currency=inv.currency,
        confidence=inv.confidence, source_references=inv.source_references, raw_values=inv.raw_values,
        missing_fields=inv.missing_fields, requires_manual_review=inv.requires_manual_review,
        validation_status="invalid" if has_error else ("warning" if errors else "valid"),
        duplicate_status=dup_status, extraction_provider=provider,
    )
    db.add(db_inv)
    db.flush()
    for li in inv.line_items:
        db.add(InvoiceLineItem(invoice_id=db_inv.id, description=li.description, quantity=li.quantity,
                               unit_price=li.unit_price, tax=li.tax, amount=li.amount,
                               source_reference=li.source_reference))
    for e in errors:
        db.add(ValidationError(invoice_id=db_inv.id, document_id=doc.id, **e))
    if dup_matches:
        db.add(ValidationError(invoice_id=db_inv.id, document_id=doc.id, rule="duplicate",
                               field="invoice_number", severity="error" if dup_status == "confirmed" else "warning",
                               message=f"Duplicate status={dup_status}: {dup_matches}",
                               actual=str(dup_matches)))
    return db_inv


def run_document_job(db: Session, job_id: str, document_id: str, file_path: str) -> None:
    settings = get_settings()
    job = db.get(ProcessingJob, job_id)
    doc = db.get(Document, document_id)
    if not doc or not job:
        return
    start = time.time()
    job.status = JobStatus.processing
    job.started_at = __import__("datetime").datetime.now(__import__("datetime").timezone.utc)
    doc.status = DocStatus.processing
    _history(db, doc.id, job.id, "processing_started")
    db.commit()
    try:
        path = Path(file_path)
        processor, ftype = get_processor(path)
        if processor is None:
            raise ValueError(f"Unsupported file type: {path.suffix}")
        unified = processor.process(path, doc.id, doc.original_filename)
        if unified.status == "failed" and not unified.pages:
            raise RuntimeError("; ".join(unified.warnings) or "Document processing failed")
        doc.file_type = ftype
        doc.extracted_text = unified.extracted_text
        doc.warnings = unified.warnings
        doc.processing_metadata = unified.metadata
        doc.page_count = unified.page_count if ftype in ("pdf", "image") else sum(
            1 for p in unified.pages if p.kind == "page")
        doc.sheet_count = len([p for p in unified.pages if p.kind == "sheet"])
        for p in unified.pages:
            db.add(DocumentPage(document_id=doc.id, kind=p.kind, page_number=p.page_number,
                                sheet_name=p.sheet_name, text=p.text, tables=p.tables, rows=p.rows,
                                extraction_method=p.extraction_method, metadata_json=p.metadata))
        # ---- extraction ----
        existing_invoices = db.query(Invoice).filter(Invoice.id != None).all()  # noqa: E711
        existing = [ExtractedInvoice(invoice_number=i.invoice_number, supplier_name=i.supplier_name,
                                     invoice_date=i.invoice_date, total=i.total)
                    for i in existing_invoices]
        extracted: list[tuple[ExtractedInvoice, str]] = []
        classify = unified.metadata.get("sheet_count", 0) > 0 or ftype in ("excel", "csv")
        if classify:
            doc.document_class = "invoice_register"
            for inv in invoices_from_spreadsheet(unified):
                extracted.append((inv, "spreadsheet_mapping"))
            if not extracted and unified.extracted_text.strip():
                inv, prov, _ = extract_invoice(unified.extracted_text, {})
                inv.document_class = "invoice_register"
                extracted.append((inv, prov))
        else:
            # one invoice per document: use full text, page refs retained in source_references
            inv, prov, w = extract_invoice(unified.extracted_text, {"document_id": doc.id})
            inv.document_class = "invoice"
            unified.warnings.extend(w)
            # attach per-field page references by searching pages for raw values
            for field, raw in (inv.raw_values or {}).items():
                if raw:
                    for p in unified.pages:
                        if str(raw).splitlines()[0] in (p.text or ""):
                            inv.source_references[field] = {"page": p.page_number, "method": p.extraction_method}
                            break
            extracted.append((inv, prov))
        for inv, prov in extracted:
            _persist_invoice(db, doc, inv, prov, existing)
            existing.append(ExtractedInvoice(invoice_number=inv.invoice_number,
                                             supplier_name=inv.supplier_name,
                                             invoice_date=inv.invoice_date, total=inv.total))
        # ---- chunks + embeddings for search ----
        chunks: list[tuple[str, dict]] = []
        if unified.pages:
            for p in unified.pages:
                if p.text.strip():
                    ref = {"page": p.page_number, "sheet": p.sheet_name}
                    chunks.append((p.text, ref))
        elif unified.extracted_text.strip():
            chunks.append((unified.extracted_text, {}))
        for idx, (txt, ref) in enumerate(chunks):
            emb, eprov = embed_text(txt)
            db.add(DocumentChunk(document_id=doc.id, chunk_index=idx, source_reference=ref,
                                 text=txt[:20000], embedding=emb, embedding_provider=eprov))
        doc.status = DocStatus.completed if unified.status != "partial" else DocStatus.partial
        job.status = JobStatus.completed
        _history(db, doc.id, job.id, "processing_completed",
                 {"pages": len(unified.pages), "invoices": len(extracted), "warnings": unified.warnings})
    except Exception as e:
        traceback.print_exc()
        doc.status = DocStatus.failed
        doc.error_message = str(e)
        job.status = JobStatus.failed
        job.error_message = str(e)
        _history(db, doc.id, job.id, "processing_failed", {"error": str(e)})
    finally:
        job.duration_seconds = round(time.time() - start, 3)
        job.finished_at = __import__("datetime").datetime.now(__import__("datetime").timezone.utc)
        db.commit()
