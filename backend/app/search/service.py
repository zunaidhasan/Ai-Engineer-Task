"""Keyword (portable ILIKE + ranking) and semantic (embedding cosine) search.
Semantic falls back to keyword ranking when embeddings are unavailable."""
from sqlalchemy.orm import Session
from ..extraction.provider import embed_text, cosine
from ..models.models import Document, DocumentChunk, Invoice


def keyword_search(db: Session, q: str, limit: int = 20, supplier: str | None = None,
                   doc_type: str | None = None, status: str | None = None) -> list[dict]:
    terms = [t for t in q.replace(",", " ").split() if t]
    query = db.query(Document)
    if doc_type:
        query = query.filter(Document.file_type == doc_type)
    if status:
        query = query.filter(Document.status == status)
    docs = query.all()
    results = []
    for d in docs:
        text = (d.extracted_text or "")
        low = text.lower()
        score = sum(low.count(t.lower()) for t in terms) if terms else 0
        inv_suppliers = [i.supplier_name for i in d.invoices if i.supplier_name]
        if supplier and not any(supplier.lower() in (s or "").lower() for s in inv_suppliers):
            continue
        if terms and score == 0 and not any(t.lower() in (s or "").lower() for s in inv_suppliers for t in terms):
            continue
        snippet = _snippet(text, terms)
        results.append({"document_id": d.id, "filename": d.original_filename, "file_type": d.file_type,
                        "status": str(d.status), "score": float(score), "snippet": snippet,
                        "match_type": "keyword"})
    return sorted(results, key=lambda r: -r["score"])[:limit]


def semantic_search(db: Session, q: str, limit: int = 10) -> list[dict]:
    qvec, _ = embed_text(q)
    chunks = db.query(DocumentChunk).filter(DocumentChunk.embedding.isnot(None)).all()
    scored = []
    for c in chunks:
        s = cosine(qvec, c.embedding or [])
        scored.append((s, c))
    top = sorted(scored, key=lambda t: -t[0])[:limit]
    if not chunks:  # documented fallback: no embeddings indexed -> keyword
        return [{**r, "match_type": "keyword_fallback"} for r in keyword_search(db, q, limit)]
    out = []
    for s, c in top:
        doc = db.get(Document, c.document_id)
        out.append({"document_id": c.document_id,
                    "filename": doc.original_filename if doc else None,
                    "file_type": doc.file_type if doc else None,
                    "status": str(doc.status) if doc else None,
                    "score": round(float(s), 4), "snippet": c.text[:300],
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
