"""Cross-document verification (PDF↔PDF, PDF↔Excel/CSV).

Matching is explainable: candidates are scored on normalized invoice number,
supplier, date, total. A pair is only 'matched' when the score is unambiguous;
ties/weak evidence are flagged ambiguous/probable instead of assumed.
"""
from decimal import Decimal
from ..schemas.schemas import ExtractedInvoice
from ..validation.engine import normalize_invoice_number, normalize_name

FIELDS = ["invoice_number", "supplier_name", "invoice_date", "customer_name",
          "currency", "subtotal", "tax", "total"]


def _val(inv: ExtractedInvoice, f: str):
    return getattr(inv, f)


def _str(v):
    return None if v is None else str(v)


def compare_pair(a: ExtractedInvoice, b: ExtractedInvoice, tolerance: Decimal) -> dict:
    comps = []
    for f in FIELDS:
        va, vb = _val(a, f), _val(b, f)
        entry = {"field": f, "value_a": _str(va), "value_b": _str(vb), "difference": None, "status": "missing"}
        if va is None and vb is None:
            entry["status"] = "missing_both"
        elif va is None or vb is None:
            entry["status"] = "missing_one"
        elif isinstance(va, Decimal) and isinstance(vb, Decimal):
            diff = va - vb
            entry["difference"] = str(diff)
            entry["status"] = "match" if abs(diff) <= tolerance else "mismatch"
        elif f == "invoice_number":
            entry["status"] = "match" if normalize_invoice_number(str(va)) == normalize_invoice_number(str(vb)) else "mismatch"
        elif f in ("supplier_name", "customer_name"):
            entry["status"] = "match" if normalize_name(str(va)) == normalize_name(str(vb)) else "mismatch"
        else:
            entry["status"] = "match" if str(va).strip().lower() == str(vb).strip().lower() else "mismatch"
        comps.append(entry)
    # line items summary: only comparable when BOTH sides carry line items.
    # Registers (Excel/CSV) usually have no item columns, so an empty side must not
    # downgrade an otherwise exact match to "partial".
    la = [(li.description, li.amount) for li in a.line_items]
    lb = [(li.description, li.amount) for li in b.line_items]
    if la and lb:
        comps.append({"field": "line_items", "value_a": [[d, _str(v)] for d, v in la],
                      "value_b": [[d, _str(v)] for d, v in lb], "difference": None,
                      "status": "match" if la == lb else "mismatch"})
    statuses = [c["status"] for c in comps]
    matched = sum(1 for s in statuses if s == "match")
    if "mismatch" in statuses and matched:
        overall = "partial"
    elif "mismatch" in statuses:
        overall = "mismatch"
    elif any(s == "missing_one" for s in statuses):
        overall = "partial"
    elif matched == 0:
        # nothing comparable on either side: never claim a match on absence of evidence
        overall = "no_comparable_data"
    else:
        overall = "match"
    return {"field_comparisons": comps, "verification_status": overall,
            "requires_manual_review": overall != "match"}


def score_candidate(a: ExtractedInvoice, b: ExtractedInvoice) -> tuple[float, list[str]]:
    score = 0.0
    basis = []
    if a.invoice_number and b.invoice_number and normalize_invoice_number(a.invoice_number) == normalize_invoice_number(b.invoice_number):
        score += 0.5; basis.append("invoice_number match (+0.50)")
    if a.supplier_name and b.supplier_name and normalize_name(a.supplier_name) == normalize_name(b.supplier_name):
        score += 0.25; basis.append("supplier match (+0.25)")
    if a.invoice_date and b.invoice_date and a.invoice_date == b.invoice_date:
        score += 0.15; basis.append("date match (+0.15)")
    if a.total is not None and b.total is not None and a.total == b.total:
        score += 0.10; basis.append("total match (+0.10)")
    return score, basis


def find_and_verify(source: ExtractedInvoice, candidates: list[ExtractedInvoice],
                    tolerance: Decimal) -> dict:
    """Pick best candidate; flag ambiguous when top two tie or score too low."""
    scored = sorted(((score_candidate(source, c)[0], score_candidate(source, c)[1], c) for c in candidates),
                    key=lambda t: -t[0])
    if not scored or scored[0][0] == 0:
        return {"verification_status": "missing_record", "match_score": 0.0,
                "match_basis": "No candidate shares invoice number, supplier, date, or total",
                "field_comparisons": [], "requires_manual_review": True, "candidate_index": None}
    top_score, top_basis, top = scored[0]
    ambiguous = len(scored) > 1 and scored[1][0] == top_score
    result = compare_pair(source, top, tolerance)
    result["match_score"] = top_score
    result["match_basis"] = "; ".join(top_basis) or "no shared identifiers"
    result["candidate_index"] = candidates.index(top)
    if top_score < 0.5:
        result["verification_status"] = "uncertain"
        result["requires_manual_review"] = True
    elif ambiguous:
        result["verification_status"] = "ambiguous"
        result["requires_manual_review"] = True
    return result
