"""Deterministic validation — independent of any LLM. Decimal arithmetic only."""
import re
from decimal import Decimal
from ..schemas.schemas import ExtractedInvoice


def normalize_invoice_number(v: str | None) -> str | None:
    if not v:
        return None
    return re.sub(r"[^A-Za-z0-9]", "", str(v)).upper() or None


def normalize_name(v: str | None) -> str | None:
    if not v:
        return None
    return re.sub(r"\s+", " ", re.sub(r"[^A-Za-z0-9 ]", "", str(v).lower())).strip() or None


REQUIRED = ["invoice_number", "supplier_name", "invoice_date", "total", "currency"]


def validate_invoice(inv: ExtractedInvoice, tolerance: Decimal) -> list[dict]:
    """Returns list of {rule, field, severity, message, expected, actual}."""
    errors: list[dict] = []

    def err(rule, field, msg, expected=None, actual=None, severity="error"):
        errors.append({"rule": rule, "field": field, "severity": severity, "message": msg,
                       "expected": expected, "actual": actual})

    for f in REQUIRED:
        if getattr(inv, f) is None:
            err("required_field", f, f"Missing required field: {f}")
    for f in ("subtotal", "tax", "total"):
        v = getattr(inv, f)
        if v is not None and v < 0:
            err("negative_value", f, f"{f} is negative: {v}", actual=str(v))
    for i, li in enumerate(inv.line_items):
        for f in ("quantity", "unit_price", "amount", "tax"):
            v = getattr(li, f)
            if v is not None and v < 0:
                err("negative_value", f"line_items[{i}].{f}", f"Line item {i} {f} is negative", actual=str(v))
        if li.quantity is not None and li.unit_price is not None and li.amount is not None:
            expected = li.quantity * li.unit_price
            if abs(expected - li.amount) > tolerance:
                err("line_arithmetic", f"line_items[{i}].amount",
                    f"Line {i}: quantity*unit_price={expected} != amount={li.amount}",
                    expected=str(expected), actual=str(li.amount))
    if inv.subtotal is not None and inv.line_items:
        amounts = [li.amount for li in inv.line_items if li.amount is not None]
        if amounts and len(amounts) == len(inv.line_items):
            s = sum(amounts, Decimal("0"))
            if abs(s - inv.subtotal) > tolerance:
                err("subtotal_vs_line_items", "subtotal",
                    f"Sum of line amounts {s} != subtotal {inv.subtotal}",
                    expected=str(s), actual=str(inv.subtotal))
    if inv.subtotal is not None and inv.total is not None:
        tax = inv.tax if inv.tax is not None else Decimal("0")
        expected_total = inv.subtotal + tax
        if abs(expected_total - inv.total) > tolerance:
            err("total_arithmetic", "total",
                f"subtotal+tax={expected_total} != total={inv.total}",
                expected=str(expected_total), actual=str(inv.total))
    if inv.subtotal is None and inv.tax is not None and inv.total is not None:
        err("missing_subtotal", "subtotal", "Subtotal missing; total cannot be reconciled", severity="warning")
    if inv.tax is None and inv.subtotal is not None and inv.total is not None and inv.total != inv.subtotal:
        err("missing_tax", "tax", "Tax missing but total differs from subtotal", severity="warning")
    return errors


def detect_duplicate(candidate: ExtractedInvoice, others: list[ExtractedInvoice]) -> tuple[str, list[dict]]:
    """Returns (status, matches). confirmed = normalized number+supplier (+date/total corroboration
    when present); probable = number-only or supplier+date+total without number."""
    matches = []
    status = "none"
    cn = normalize_invoice_number(candidate.invoice_number)
    cs = normalize_name(candidate.supplier_name)
    for o in others:
        on = normalize_invoice_number(o.invoice_number)
        os_ = normalize_name(o.supplier_name)
        same_number = cn and on and cn == on
        same_supplier = cs and os_ and cs == os_
        same_date = candidate.invoice_date and o.invoice_date and candidate.invoice_date == o.invoice_date
        same_total = (candidate.total is not None and o.total is not None and candidate.total == o.total)
        if same_number and same_supplier:
            st = "confirmed" if (same_date or same_total or candidate.invoice_date is None or o.invoice_date is None) else "probable"
            matches.append({"invoice_number": o.invoice_number, "supplier_name": o.supplier_name,
                            "invoice_date": o.invoice_date, "total": str(o.total) if o.total is not None else None,
                            "status": st, "basis": "normalized invoice_number + supplier"})
            status = "confirmed" if st == "confirmed" else max(status, "probable", key=lambda x: x == "confirmed")
        elif same_number:
            matches.append({"invoice_number": o.invoice_number, "supplier_name": o.supplier_name,
                            "invoice_date": o.invoice_date, "total": str(o.total) if o.total is not None else None,
                            "status": "probable", "basis": "normalized invoice_number only; supplier differs/unknown"})
            if status == "none":
                status = "probable"
        elif same_supplier and same_date and same_total:
            matches.append({"invoice_number": o.invoice_number, "supplier_name": o.supplier_name,
                            "invoice_date": o.invoice_date, "total": str(o.total) if o.total is not None else None,
                            "status": "probable", "basis": "supplier + date + total (no invoice number match)"})
            if status == "none":
                status = "probable"
    return status, matches
