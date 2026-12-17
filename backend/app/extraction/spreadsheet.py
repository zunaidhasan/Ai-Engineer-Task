"""Map spreadsheet/CSV register rows -> ExtractedInvoice records (deterministic).
Column names are matched case/space-insensitively; financial cells parsed as Decimal."""
import re
from decimal import Decimal
from ..schemas.schemas import ExtractedInvoice, LineItemIn, UnifiedDocument
from .provider import parse_money, normalize_date, detect_currency

ALIASES = {
    "invoice_number": ["invoice number", "invoice no", "invoice", "inv no", "inv number", "number"],
    "invoice_date": ["invoice date", "date"],
    "supplier_name": ["supplier name", "supplier", "vendor", "vendor name", "seller"],
    "customer_name": ["customer name", "customer", "client", "buyer", "bill to"],
    "subtotal": ["subtotal", "sub total", "net amount", "amount before tax"],
    "tax": ["tax", "vat", "gst", "tax amount"],
    "total": ["total", "total amount", "amount", "grand total", "amount due"],
    "currency": ["currency", "curr"],
    "description": ["description", "item", "items", "particulars", "details"],
    "quantity": ["quantity", "qty"],
    "unit_price": ["unit price", "price", "rate"],
    "amount": ["line amount", "line total"],
}


def _norm_key(k: str) -> str:
    return re.sub(r"[^a-z0-9 ]", "", str(k).lower()).strip()


def _pick(row: dict, field: str):
    wanted = ALIASES[field]
    for k, v in row.items():
        if k.startswith("_"):
            continue
        if _norm_key(k) in wanted:
            return v
    return None


def invoices_from_spreadsheet(doc: UnifiedDocument) -> list[ExtractedInvoice]:
    out: list[ExtractedInvoice] = []
    for page in doc.pages:
        for row in page.rows:
            if "values" in row:
                continue
            ref = {"sheet": page.sheet_name, "row": row.get("_row")}
            inv_no = _pick(row, "invoice_number")
            total = parse_money(_pick(row, "total"))
            subtotal = parse_money(_pick(row, "subtotal"))
            tax = parse_money(_pick(row, "tax"))
            desc = _pick(row, "description")
            if not inv_no and total is None and not desc:
                continue  # not an invoice-like row
            raw_date = _pick(row, "invoice_date")
            currency = _pick(row, "currency") or detect_currency(" ".join(str(v) for v in row.values() if v))
            items: list[LineItemIn] = []
            qty = parse_money(_pick(row, "quantity"))
            up = parse_money(_pick(row, "unit_price"))
            if desc or qty is not None or up is not None:
                amt = parse_money(_pick(row, "amount"))
                if amt is None and qty is not None and up is not None:
                    amt = qty * up
                items.append(LineItemIn(description=str(desc) if desc else "", quantity=qty,
                                         unit_price=up, tax=tax if len(items) == 0 else None,
                                         amount=amt, source_reference=ref))
            inv = ExtractedInvoice(
                invoice_number=str(inv_no) if inv_no is not None else None,
                invoice_date=normalize_date(str(raw_date)) if raw_date else None,
                supplier_name=str(v) if (v := _pick(row, "supplier_name")) is not None else None,
                customer_name=str(v) if (v := _pick(row, "customer_name")) is not None else None,
                subtotal=subtotal, tax=tax, total=total,
                currency=str(currency).upper() if currency else None,
                line_items=items,
                source_references={"row": ref},
                raw_values={k: v for k, v in row.items()},
                document_class="invoice_register_row",
            )
            inv.missing_fields = [f for f in ("invoice_number", "invoice_date", "supplier_name",
                                              "subtotal", "tax", "total", "currency")
                                  if getattr(inv, f) is None]
            inv.requires_manual_review = bool(inv.missing_fields)
            out.append(inv)
    return out
