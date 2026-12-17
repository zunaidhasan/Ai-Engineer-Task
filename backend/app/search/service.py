"""Keyword and semantic search.

Filtering (document type, processing status, supplier, date range, amount range) is applied in
SQL so the API never loads the whole corpus per request; scoring only runs over the bounded
candidate set. Semantic search restricts chunk loading to the filtered document ids and falls
back to keyword ranking when no embeddings are indexed.
"""
from decimal import Decimal, InvalidOperation

from sqlalchemy import and_, or_
from sqlalchemy.orm import Session

from ..extraction.provider import embed_text, cosine
from ..models.models import Document, DocumentChunk, Invoice

MAX_KEYWORD_CANDIDATES = 500
MAX_SEMANTIC_CHUNKS = 2000


def _dec(v) -> Decimal | None:
    if v is None or v == "":
        return None
    try:
        return Decimal(str(v))
    except (InvalidOperation, ValueError):
        return None


def _filtered_document_ids(db: Session, supplier: str | None, doc_type: str | None,
                           status: str | None, date_from: str | None, date_to: str | None,
                           min_total: str | None, max_total: str | None) -> list[str] | None:
    """Return matching document ids, or None when no invoice-level filter is active."""
    if not any([supplier, date_from, date_to, min_total, max_total]):
        return None
    q = db.query(Invoice.document_id).distinct()
    if supplier:
        q = q.filter(Invoice.supplier_name.ilike(f"%{supplier}%"))
    if date_from:
        q = q.filter(Invoice.invoice_date >= date_from)
    if date_to:
        q = q.filter(Invoice.invoice_date <= date_to)
    lo, hi = _dec(min_total), _dec(max_total)
    if lo is not None:
        q = q.filter(Invoice.total >= lo)
    if hi is not None:
        q = q.filter(Invoice.total <= hi)
    ids = [row[0] for row in q.all()]
    if not ids:
        return []
    # intersect with document-level filters
    dq = db.query(Document.id).filter(Document.id.in_(ids))
    if doc_type:
        dq = dq.filter(Document.file_type == doc_type)
    if status:
        dq = dq.filter(Document.status == status)
    return [row[0] for row in dq.all()]


def _base_query(db: Session, doc_type: str | None, status: str | None,
                allowed_ids: list[str] | None, terms: list[str]):
    q = db.query(Document)
    if doc_type:
        q = q.filter(Document.file_type == doc_type)
    if status:
        q = q.filter(Document.status == status)
    if allowed_ids is not None:
        q = q.filter(Document.id.in_(allowed_ids))
    if terms:
        q = q.filter(or_(*[Document.extracted_text.ilike(f"%{t}%") for t in terms],
                         *[Document.original_filename.ilike(f"%{t}%") for t in terms]))
    return q


def keyword_search(db: Session, q: str, limit: int = 20, supplier: str | None = None,
                   doc_type: str | None = None, status: str | None = None,
                   date_from: str | None = None, date_to: str | None = None,
                   min_total: str | None = None, max_total: str | None = None) -> list[dict]:
    terms = [t for t in q.replace(",", " ").split() if t]
    allowed = _filtered_document_ids(db, supplier, doc_type, status, date_from, date_to,
                                     min_total, max_total)
    if allowed == []:
        return []
    docs = (_base_query(db, doc_type, status, allowed, terms)
            .order_by(Document.created_at.desc())
            .limit(MAX_KEYWORD_CANDIDATES).all())
    results = []
    for d in docs:
        text = d.extracted_text or ""
        low = text.lower()
        score = sum(low.count(t.lower()) for t in terms) if terms else 1.0
        snippet = _snippet(text, terms)
        results.append({"document_id": d.id, "filename": d.original_filename, "file_type": d.file_type,
                        "status": d.status.value if d.status else None,
                        "score": float(score), "snippet": snippet, "match_type": "keyword"})
    return sorted(results, key=lambda r: -r["score"])[:limit]


def semantic_search(db: Session, q: str, limit: int = 10, supplier: str | None = None,
                    doc_type: str | None = None, status: str | None = None,
                    date_from: str | None = None, date_to: str | None = None,
                    min_total: str | None = None, max_total: str | None = None) -> list[dict]:
    allowed = _filtered_document_ids(db, supplier, doc_type, status, date_from, date_to,
                                     min_total, max_total)
    if allowed == []:
        return []
    cq = db.query(DocumentChunk).filter(DocumentChunk.embedding.isnot(None))
    if allowed is not None:
        cq = cq.filter(DocumentChunk.document_id.in_(allowed))
    if doc_type or status:
        dq = db.query(Document.id)
        if doc_type:
            dq = dq.filter(Document.file_type == doc_type)
        if status:
            dq = dq.filter(Document.status == status)
        cq = cq.filter(DocumentChunk.document_id.in_([r[0] for r in dq.all()]))
    chunks = cq.limit(MAX_SEMANTIC_CHUNKS).all()
    if not chunks:  # documented fallback: no embeddings indexed -> keyword
        return [{**r, "match_type": "keyword_fallback"} for r in
                keyword_search(db, q, limit, supplier, doc_type, status, date_from, date_to,
                               min_total, max_total)]
    qvec, _ = embed_text(q)
    scored = sorted(((cosine(qvec, c.embedding or []), c) for c in chunks), key=lambda t: -t[0])[:limit]
    doc_cache: dict[str, Document | None] = {}
    out = []
    for s, c in scored:
        if c.document_id not in doc_cache:
            doc_cache[c.document_id] = db.get(Document, c.document_id)
        doc = doc_cache[c.document_id]
        out.append({"document_id": c.document_id,
                    "filename": doc.original_filename if doc else None,
                    "file_type": doc.file_type if doc else None,
                    "status": doc.status.value if doc and doc.status else None,
                    "score": round(float(s), 4), "snippet": (c.text or "")[:300],
                    "source_reference": c.source_reference, "match_type": "semantic",
                    "embedding_provider": c.embedding_provider})
    return out


def _snippet(text: str, terms: list[str]) -> str:
    if not text:
        return ""
    low = text.lower()
    for t in terms:
        i = low.find(t.lower())
        if i >= 0:
            return text[max(0, i - 80): i + 160].replace("\n", " ")
    return text[:240].replace("\n", " ")
