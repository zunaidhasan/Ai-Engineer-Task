from decimal import Decimal
from pathlib import Path
import pymupdf
import pytest
from app.processors import get_processor
from app.processors.ocr_processor import ocr_available

SAMPLE = Path(__file__).parent.parent.parent / "sample_data"


def test_digital_pdf():
    p = SAMPLE / "invoice_001_digital.pdf"
    proc, ft = get_processor(p)
    u = proc.process(p, "t1", p.name)
    assert ft == "pdf" and u.status == "completed"
    assert "INV-2025-001" in u.extracted_text
    assert u.pages[0].extraction_method == "digital"


def test_multipage_pdf(tmp_path):
    p = SAMPLE / "invoice_003_multipage.pdf"
    proc, _ = get_processor(p)
    u = proc.process(p, "t2", p.name)
    assert len(u.pages) == 2
    assert [pg.page_number for pg in u.pages] == [1, 2]


def test_scanned_pdf_ocr():
    ok, _engine = ocr_available()
    if not ok:
        pytest.skip("No OCR engine available on this host")
    p = SAMPLE / "invoice_002_scanned.pdf"
    proc, _ = get_processor(p)
    u = proc.process(p, "t3", p.name)
    assert u.pages[0].extraction_method.startswith("ocr")
    assert "INV-2025-002" in u.extracted_text


def test_corrupt_pdf_fails_gracefully(tmp_path):
    bad = tmp_path / "bad.pdf"
    bad.write_bytes(b"this is not a pdf at all")
    proc, _ = get_processor(bad)
    u = proc.process(bad, "t4", bad.name)
    assert u.status == "failed" and u.warnings


def test_excel_multi_sheet():
    p = SAMPLE / "financial_register.xlsx"
    proc, ft = get_processor(p)
    u = proc.process(p, "t5", p.name)
    assert ft == "excel"
    sheets = [pg.sheet_name for pg in u.pages]
    assert sheets == ["Register", "January Summary"]
    assert u.pages[0].rows and u.pages[0].rows[0]["_row"] == 2


def test_csv_semicolon():
    p = SAMPLE / "financial_register.csv"
    proc, ft = get_processor(p)
    u = proc.process(p, "t6", p.name)
    assert ft == "csv"
    assert u.metadata["delimiter"] == ";"
    assert u.pages[0].rows[0]["Invoice Number"] == "INV-2025-002"


def test_image_ocr(tmp_path):
    ok, _ = ocr_available()
    if not ok:
        pytest.skip("No OCR engine available on this host")
    p = SAMPLE / "invoice_002_image.png"
    proc, ft = get_processor(p)
    u = proc.process(p, "t7", p.name)
    assert ft == "image"
    assert "INV-2025-002" in u.extracted_text
