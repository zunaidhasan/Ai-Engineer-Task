from decimal import Decimal
from pathlib import Path
from app.extraction.provider import extract_invoice, normalize_date, parse_money
from app.extraction.spreadsheet import invoices_from_spreadsheet
from app.processors import get_processor
from app.schemas.schemas import ExtractedInvoice, LineItemIn
from app.validation.engine import validate_invoice, detect_duplicate
from app.cross_verification.service import compare_pair, find_and_verify

TOL = Decimal("0.01")
SAMPLE = Path(__file__).parent.parent.parent / "sample_data"
TEXT = """INVOICE
Invoice No: INV-2025-001
Invoice Date: 2025-01-15
Supplier: Acme Supplies Ltd
Customer: Globex Corporation
Widget A  2 x 250.00 = 500.00
Subtotal: $500.00
Tax: $50.00
Total: $550.00
Currency: $"""


def test_rule_based_extraction_all_fields():
    inv, prov, _ = extract_invoice(TEXT, {"page": 1})
    assert prov == "rule_based"
    assert inv.invoice_number == "INV-2025-001"
    assert inv.invoice_date == "2025-01-15"
    assert inv.supplier_name == "Acme Supplies Ltd"
    assert inv.subtotal == Decimal("500.00") and inv.total == Decimal("550.00")
    assert inv.currency == "USD"
    assert len(inv.line_items) == 1 and inv.line_items[0].amount == Decimal("500.00")
    assert inv.missing_fields == []


def test_missing_values_stay_null_not_invented():
    inv, _, _ = extract_invoice("Invoice No: INV-9\nSupplier: Someone", {})
    assert inv.total is None and inv.subtotal is None and inv.tax is None
    assert "total" in inv.missing_fields and inv.requires_manual_review


def test_date_normalization_ambiguity():
    assert normalize_date("2025-01-15") == "2025-01-15"
    assert normalize_date("15 Jan 2025") == "2025-01-15"
    assert normalize_date("03/04/2025") is None  # ambiguous -> null, original preserved by caller
    assert normalize_date("15/01/2025") == "2025-01-15"


def test_money_parsing():
    assert parse_money("$1,000.00") == Decimal("1000.00")
    assert parse_money("EUR892.50") == Decimal("892.50")
    assert parse_money(None) is None and parse_money("abc") is None


def test_arithmetic_validation():
    inv, _, _ = extract_invoice(TEXT.replace("Total: $550.00", "Total: $999.00"), {})
    rules = {e["rule"] for e in validate_invoice(inv, TOL)}
    assert "total_arithmetic" in rules


def test_line_arithmetic_validation():
    inv = ExtractedInvoice(invoice_number="X", supplier_name="S", invoice_date="2025-01-01",
                           total=Decimal("999"), currency="USD",
                           line_items=[LineItemIn(description="a", quantity=Decimal("2"),
                                                  unit_price=Decimal("10"), amount=Decimal("25"))])
    rules = {e["rule"] for e in validate_invoice(inv, TOL)}
    assert "line_arithmetic" in rules


def test_required_and_negative_validation():
    inv = ExtractedInvoice(total=Decimal("-5"))
    rules = {e["rule"] for e in validate_invoice(inv, TOL)}
    assert "required_field" in rules and "negative_value" in rules


def test_duplicate_detection():
    a = ExtractedInvoice(invoice_number="INV-2025-001", supplier_name="Acme Supplies Ltd",
                         invoice_date="2025-01-15", total=Decimal("1100"))
    b = ExtractedInvoice(invoice_number="inv 2025 001", supplier_name="acme supplies ltd",
                         invoice_date="2025-01-15", total=Decimal("1100"))
    status, matches = detect_duplicate(a, [b])
    assert status == "confirmed" and matches


def test_cross_verification_pdf_vs_excel_mismatch():
    a = ExtractedInvoice(invoice_number="INV-2025-001", supplier_name="Acme Supplies Ltd",
                         invoice_date="2025-01-15", customer_name="Globex Corporation",
                         subtotal=Decimal("1000"), tax=Decimal("100"), total=Decimal("1100"), currency="USD")
    b = ExtractedInvoice(invoice_number="INV-2025-001", supplier_name="Acme Supplies Ltd",
                         invoice_date="2025-01-15", customer_name="Globex Corporation",
                         subtotal=Decimal("1000"), tax=Decimal("100"), total=Decimal("1150"), currency="USD")
    r = compare_pair(a, b, TOL)
    total_cmp = [c for c in r["field_comparisons"] if c["field"] == "total"][0]
    assert total_cmp["status"] == "mismatch" and total_cmp["difference"] == "-50"
    assert r["requires_manual_review"]


def test_cross_verification_auto_match_and_missing():
    a = ExtractedInvoice(invoice_number="INV-1", supplier_name="Acme", total=Decimal("10"))
    b = ExtractedInvoice(invoice_number="INV-1", supplier_name="Acme", total=Decimal("10"))
    r = find_and_verify(a, [b], TOL)
    assert r["verification_status"] == "match" and r["match_score"] >= 0.5
    r2 = find_and_verify(a, [ExtractedInvoice(invoice_number="OTHER", supplier_name="Zed")], TOL)
    assert r2["verification_status"] == "missing_record"


def test_spreadsheet_rows_to_invoices():
    p = SAMPLE / "financial_register.xlsx"
    proc, _ = get_processor(p)
    u = proc.process(p, "t", p.name)
    invs = invoices_from_spreadsheet(u)
    assert len(invs) == 3
    assert invs[0].total == Decimal("1100.00")
    assert invs[0].source_references["row"]["sheet"] == "Register"
