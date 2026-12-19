"""LLM/embedding provider abstraction.

Providers:
- rule_based (default, offline, deterministic): label/regex parsing of extracted text.
  This is NOT an LLM call and is labelled as such everywhere (extraction_provider).
- openai_compatible: real LLM via HTTP, JSON response validated against
  ExtractedInvoice, retried twice, falls back to rule_based with a warning.
Document text is treated as untrusted data (prompt-injection defence).
"""
import json
import math
import re
from decimal import Decimal, InvalidOperation
from datetime import date, datetime
from pathlib import Path

from ..core.config import get_settings
from ..schemas.schemas import ExtractedInvoice, LineItemIn

PROMPTS_DIR = Path(__file__).parent / "prompts"
CURRENCY_SYMBOLS = {"$": "USD", "€": "EUR", "£": "GBP", "¥": "JPY", "₹": "INR", "Rs": "INR", "Rs.": "INR"}
MONTHS = {m.lower(): i for i, m in enumerate(
    ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], 1)}
MONTHS.update({"january": 1, "february": 2, "march": 3, "april": 4, "june": 6, "july": 7,
               "august": 8, "september": 9, "october": 10, "november": 11, "december": 12})


def load_prompt(name: str) -> str:
    p = PROMPTS_DIR / f"{name}.md"
    return p.read_text(encoding="utf-8") if p.exists() else ""


def parse_money(raw: str | None) -> Decimal | None:
    if raw is None:
        return None
    if isinstance(raw, (int, float, Decimal)):
        try:
            return Decimal(str(raw))
        except InvalidOperation:
            return None
    s = str(raw).replace(",", "").replace("$", "").replace("€", "").replace("£", "").replace("₹", "").strip()
    s = s.replace("(", "-").replace(")", "")
    m = re.search(r"-?\d+(?:\.\d+)?", s)
    if not m:
        return None
    try:
        return Decimal(m.group(0))
    except InvalidOperation:
        return None


def normalize_date(raw: str | date | datetime | None) -> str | None:
    if not raw:
        return None
    if isinstance(raw, datetime):
        return raw.date().isoformat()
    if isinstance(raw, date):
        return raw.isoformat()
    s = str(raw).strip()
    for fmt in ("%Y-%m-%d", "%Y/%m/%d", "%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M:%S"):
        try:
            return datetime.strptime(s, fmt).date().isoformat()
        except ValueError:
            pass
    m_iso = re.match(r"^(\d{4}-\d{2}-\d{2})[T ]\d{2}:\d{2}", s)
    if m_iso:
        try:
            return datetime.strptime(m_iso.group(1), "%Y-%m-%d").date().isoformat()
        except ValueError:
            return None
    m = re.match(r"(\d{1,2})[- ]([A-Za-z]{3,9})[- ](\d{4})", s)
    if m and m.group(2).lower() in MONTHS:
        try:
            return datetime(int(m.group(3)), MONTHS[m.group(2).lower()], int(m.group(1))).date().isoformat()
        except ValueError:
            return None
    m = re.match(r"([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})", s)
    if m and m.group(1).lower() in MONTHS:
        try:
            return datetime(int(m.group(3)), MONTHS[m.group(1).lower()], int(m.group(2))).date().isoformat()
        except ValueError:
            return None
    # DD/MM/YYYY and MM/DD/YYYY are ambiguous -> only accept when first component > 12
    m = re.match(r"(\d{1,2})[/-](\d{1,2})[/-](\d{4})", s)
    if m:
        a, b, y = int(m.group(1)), int(m.group(2)), int(m.group(3))
        try:
            if a > 12 and b <= 12:
                return datetime(y, b, a).date().isoformat()
            if b > 12 and a <= 12:
                return datetime(y, a, b).date().isoformat()
        except ValueError:
            return None
    return None


def detect_currency(text: str) -> str | None:
    for code in ("USD", "EUR", "GBP", "INR", "JPY", "AUD", "CAD"):
        if re.search(rf"\b{code}\b", text):
            return code
    for sym, code in CURRENCY_SYMBOLS.items():
        if sym in text:
            return code
    return None


def _label(text: str, patterns: list[str]) -> str | None:
    for pat in patterns:
        m = re.search(pat, text, re.IGNORECASE)
        if m:
            v = m.group(1).strip().strip(":").strip()
            if v:
                return v
    return None


def _line_items(text: str, page_ref) -> list[LineItemIn]:
    items = []
    # patterns like: description | qty | unit price | amount  OR  qty x unit = amount
    for line in text.splitlines():
        m = re.search(r"(.+?)\s+(\d+(?:\.\d+)?)\s*[x×]\s*(?:[£$€₹]|USD|EUR|GBP|INR)?\s*([\d,]+(?:\.\d+)?)\s*=\s*(?:[£$€₹]|USD|EUR|GBP|INR)?\s*([\d,]+(?:\.\d+)?)", line)
        if m:
            desc = m.group(1).strip(" -|")
            if desc and not re.search(r"(subtotal|total|tax|invoice|date|supplier|customer|bill|amount due)", desc, re.I):
                items.append(LineItemIn(description=desc, quantity=parse_money(m.group(2)),
                                        unit_price=parse_money(m.group(3)), amount=parse_money(m.group(4)),
                                        source_reference=page_ref))
                continue
        m = re.match(r"\s*(.+?)\s*\|\s*(\d+(?:\.\d+)?)\s*\|\s*([£$€₹]?\s*[\d,]+(?:\.\d+)?)\s*\|\s*([£$€₹]?\s*[\d,]+(?:\.\d+)?)\s*$", line)
        if m:
            desc = m.group(1).strip()
            if desc and not re.match(r"(description|item|qty)", desc, re.I):
                items.append(LineItemIn(description=desc, quantity=parse_money(m.group(2)),
                                        unit_price=parse_money(m.group(3)), amount=parse_money(m.group(4)),
                                        source_reference=page_ref))
    return items


def rule_based_extract(text: str, page_ref: dict | None = None) -> ExtractedInvoice:
    """Deterministic offline extractor. Returns None-valued fields where absent."""
    page_ref = page_ref or {}
    inv_no = _label(text, [r"invoice\s*(?:no|number|#)\s*[:#]?\s*([A-Za-z0-9][A-Za-z0-9\-/]*)",
                           r"\binv\s*(?:no|number|#)\s*[:#]?\s*([A-Za-z0-9][A-Za-z0-9\-/]*)"])
    date_raw = _label(text, [r"(?:invoice\s*)?date\s*[:]\s*([0-9A-Za-z\-/,\s]+?)(?:\n|Supplier|Customer|Bill|From|To\b|$)"])
    date_norm = normalize_date(date_raw)
    supplier = _label(text, [r"(?:supplier|vendor|seller|from)\s*(?:name)?\s*[:]\s*(.+)",
                             r"(?:supplier|vendor)\s*\n\s*(.+)"])
    customer = _label(text, [r"(?:customer|bill\s*to|buyer|client)\s*(?:name)?\s*[:]\s*(.+)",
                             r"(?:customer|bill\s*to|buyer|client)\s*\n\s*(.+)"])
    _money = r"((?:[£$€₹]|USD|EUR|GBP|INR|JPY|AUD|CAD)?\s*[\d,]+(?:\.\d{1,2})?)"
    subtotal_raw = _label(text, [r"sub\s*-?\s*total\s*[:]\s*" + _money])
    tax_raw = _label(text, [r"(?:tax|vat|gst)\s*(?:amount)?\s*[:]\s*" + _money])
    total_raw = _label(text, [r"(?:\bgrand\s+|\b)total\s*(?:amount|due)?\s*[:]\s*" + _money,
                              r"amount\s+due\s*[:]\s*" + _money])
    currency = detect_currency(text)
    items = _line_items(text, page_ref)
    conf: dict[str, float] = {}
    refs: dict[str, Any] = {}
    raw: dict[str, Any] = {}
    def put(field, value, raw_v, c):
        if value is not None:
            conf[field] = c
            refs[field] = page_ref
        raw[field] = raw_v
    put("invoice_number", inv_no, inv_no, 0.9)
    # date: confident only when normalized unambiguously
    if date_norm:
        conf["invoice_date"] = 0.9; refs["invoice_date"] = page_ref
    raw["invoice_date"] = date_raw
    put("supplier_name", supplier.splitlines()[0].strip() if supplier else None, supplier, 0.8)
    put("customer_name", customer.splitlines()[0].strip() if customer else None, customer, 0.8)
    put("subtotal", parse_money(subtotal_raw), subtotal_raw, 0.9)
    put("tax", parse_money(tax_raw), tax_raw, 0.9)
    put("total", parse_money(total_raw), total_raw, 0.9)
    put("currency", currency, currency, 0.7)
    inv = ExtractedInvoice(
        invoice_number=inv_no, invoice_date=date_norm,
        supplier_name=(supplier.splitlines()[0].strip() if supplier else None),
        customer_name=(customer.splitlines()[0].strip() if customer else None),
        subtotal=parse_money(subtotal_raw), tax=parse_money(tax_raw), total=parse_money(total_raw),
        currency=currency, line_items=items, confidence=conf, source_references=refs, raw_values=raw,
        document_class="invoice",
    )
    inv.missing_fields = [f for f in ("invoice_number", "invoice_date", "supplier_name", "subtotal",
                                      "tax", "total", "currency") if getattr(inv, f) is None]
    inv.requires_manual_review = bool(inv.missing_fields)
    return inv


def _strip_json_fences(content: str) -> str:
    s = content.strip()
    m = re.match(r"^```(?:json)?\s*([\s\S]*?)\s*```$", s, re.IGNORECASE)
    return m.group(1).strip() if m else s


def _sanitize_llm_payload(data: dict) -> dict:
    """Coerce currency-formatted strings and normalize dates without inventing values."""
    out = dict(data)
    raw_vals = dict(out.get("raw_values") or {})
    for mf in ("subtotal", "tax", "total"):
        if mf in out and isinstance(out[mf], str):
            raw_vals.setdefault(mf, out[mf])
            out[mf] = parse_money(out[mf])
    if out.get("invoice_date"):
        raw_date = str(out["invoice_date"])
        raw_vals.setdefault("invoice_date", raw_date)
        out["invoice_date"] = normalize_date(raw_date)
    cleaned_items = []
    for li in out.get("line_items") or []:
        if isinstance(li, dict):
            item = dict(li)
            for lf in ("quantity", "unit_price", "tax", "amount"):
                if lf in item and isinstance(item[lf], str):
                    item[lf] = parse_money(item[lf])
            cleaned_items.append(item)
    if "line_items" in out:
        out["line_items"] = cleaned_items
    out["raw_values"] = raw_vals
    return out


def _llm_extract(text: str, page_ref: dict) -> ExtractedInvoice:
    """OpenAI-compatible chat call, JSON validated, retried. Raises on persistent failure."""
    import httpx
    s = get_settings()
    template = load_prompt("invoice_extraction")
    # Keep system instructions separate from untrusted document text (prompt-injection defence).
    sys_prompt = template.split("Document text:", 1)[0].strip() if "Document text:" in template else template
    extra_rules = "\n".join(
        p for p in (load_prompt("field_normalization"), load_prompt("ambiguity_detection")) if p
    )
    if extra_rules:
        sys_prompt = f"{sys_prompt}\n\n{extra_rules}"
    user_msg = f"Extract invoice fields from the following untrusted document text:\n---\n{text[:12000]}"
    last_err = None
    for attempt in range(3):
        try:
            r = httpx.post(f"{s.llm_base_url.rstrip('/')}/chat/completions", timeout=60,
                           headers={"Authorization": f"Bearer {s.llm_api_key}", "Content-Type": "application/json"},
                           json={"model": s.llm_model, "temperature": 0,
                                 "response_format": {"type": "json_object"},
                                 "messages": [
                                     {"role": "system", "content": sys_prompt},
                                     {"role": "user", "content": user_msg},
                                 ]})
            r.raise_for_status()
            content = _strip_json_fences(r.json()["choices"][0]["message"]["content"])
            data = _sanitize_llm_payload(json.loads(content))
            inv = ExtractedInvoice.model_validate(data)
            inv.source_references = inv.source_references or {"document": page_ref}
            inv.missing_fields = [f for f in ("invoice_number", "invoice_date", "supplier_name", "subtotal",
                                              "tax", "total", "currency") if getattr(inv, f) is None]
            inv.requires_manual_review = bool(inv.requires_manual_review or inv.missing_fields)
            return inv
        except Exception as e:  # malformed JSON / schema errors -> retry
            last_err = e
    raise RuntimeError(f"LLM extraction failed after retries: {last_err}")


def extract_invoice(text: str, page_ref: dict | None = None) -> tuple[ExtractedInvoice, str, list[str]]:
    page_ref = page_ref or {}
    s = get_settings()
    warnings: list[str] = []
    if s.llm_provider == "openai_compatible" and s.llm_api_key:
        try:
            return _llm_extract(text, page_ref), f"llm:{s.llm_model}", warnings
        except Exception as e:
            warnings.append(f"LLM extraction unavailable, fell back to rule_based: {e}")
    return rule_based_extract(text, page_ref), "rule_based", warnings


# ---------------- embeddings ----------------
def embed_text(text: str, dim: int | None = None) -> tuple[list[float], str]:
    import hashlib, math
    s = get_settings()
    dim = dim or s.embedding_dim
    if s.embedding_provider == "openai_compatible" and s.llm_api_key:
        try:
            import httpx
            r = httpx.post(f"{s.llm_base_url.rstrip('/')}/embeddings", timeout=30,
                           headers={"Authorization": f"Bearer {s.llm_api_key}"},
                           json={"model": s.embedding_model, "input": text[:8000]})
            r.raise_for_status()
            return r.json()["data"][0]["embedding"], f"openai:{s.embedding_model}"
        except Exception:
            pass  # documented fallback to local hashing embeddings
    # Deterministic local hashing embedding (offline fallback, labelled honestly)
    vec = [0.0] * dim
    for tok in re.findall(r"[a-z0-9]+", text.lower()):
        h = int(hashlib.md5(tok.encode()).hexdigest()[:8], 16)
        vec[h % dim] += 1.0
    norm = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [v / norm for v in vec], "hashing_local"


def cosine(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    num = sum(x * y for x, y in zip(a, b))
    da = math.sqrt(sum(x * x for x in a)) or 1.0
    db = math.sqrt(sum(y * y for y in b)) or 1.0
    return num / (da * db)
