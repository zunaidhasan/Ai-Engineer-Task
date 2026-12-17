"""Generate labeled SYNTHETIC sample documents + ground truth (evaluation dataset)."""
import csv
import json
from pathlib import Path

OUT = Path(__file__).parent.parent / "sample_data"
OUT.mkdir(parents=True, exist_ok=True)


def invoice_text(number, date, supplier, customer, items, subtotal, tax, total, currency="$", omit_tax=False):
    lines = [f"INVOICE", f"Invoice No: {number}", f"Invoice Date: {date}",
             f"Supplier: {supplier}", f"Customer: {customer}", ""]
    for desc, qty, price, amt in items:
        lines.append(f"{desc}  {qty} x {price:.2f} = {amt:.2f}")
    lines += ["", f"Subtotal: {currency}{subtotal:,.2f}"]
    if not omit_tax:
        lines.append(f"Tax: {currency}{tax:,.2f}")
    lines.append(f"Total: {currency}{total:,.2f}")
    lines.append(f"Currency: {currency}")
    return "\n".join(lines)


def make_pdf(path, text, font_size=11):
    import pymupdf
    doc = pymupdf.open()
    page = doc.new_page(width=595, height=842)
    y = 60
    for line in text.splitlines():
        page.insert_text((50, y), line, fontsize=font_size, fontname="helv")
        y += 18
    doc.save(path)
    doc.close()


def make_image_pdf(path, text):
    from PIL import Image, ImageDraw, ImageFont
    import pymupdf
    font_path = r"C:\Windows\Fonts\arial.ttf"
    try:
        font = ImageFont.truetype(font_path, 30)
    except Exception:
        font = ImageFont.load_default()
    img = Image.new("RGB", (1400, 1750), "white")
    d = ImageDraw.Draw(img)
    y = 60
    for line in text.splitlines():
        d.text((60, y), line, fill="black", font=font)
        y += 52
    img_path = OUT / "_tmp_scan.png"
    img.save(img_path)
    doc = pymupdf.open()
    page = doc.new_page(width=595, height=842)
    page.insert_image(page.rect, filename=str(img_path))
    doc.save(path)
    doc.close()
    img_path.unlink()


def make_png(path, text):
    from PIL import Image, ImageDraw, ImageFont
    try:
        font = ImageFont.truetype(r"C:\Windows\Fonts\arial.ttf", 30)
    except Exception:
        font = ImageFont.load_default()
    img = Image.new("RGB", (1400, 1750), "white")
    d = ImageDraw.Draw(img)
    y = 60
    for line in text.splitlines():
        d.text((60, y), line, fill="black", font=font)
        y += 52
    img.save(path)


def make_multipage(path, texts):
    import pymupdf
    doc = pymupdf.open()
    for text in texts:
        page = doc.new_page(width=595, height=842)
        y = 60
        for line in text.splitlines():
            page.insert_text((50, y), line, fontsize=11, fontname="helv")
            y += 18
    doc.save(path)
    doc.close()


labels = {}

inv1 = invoice_text("INV-2025-001", "2025-01-15", "Acme Supplies Ltd", "Globex Corporation",
                    [("Widget A", 2, 250.00, 500.00), ("Widget B", 5, 100.00, 500.00)],
                    1000.00, 100.00, 1100.00)
make_pdf(OUT / "invoice_001_digital.pdf", inv1)
labels["invoice_001_digital.pdf"] = {"kind": "digital_pdf", "invoice_number": "INV-2025-001",
    "invoice_date": "2025-01-15", "supplier_name": "Acme Supplies Ltd", "customer_name": "Globex Corporation",
    "subtotal": 1000.00, "tax": 100.00, "total": 1100.00, "currency": "USD"}

inv2 = invoice_text("INV-2025-002", "2025-02-01", "Beta Trading GmbH", "Initech LLC",
                    [("Service Hours", 10, 75.00, 750.00)], 750.00, 142.50, 892.50, currency="EUR")
make_image_pdf(OUT / "invoice_002_scanned.pdf", inv2)
make_png(OUT / "invoice_002_image.png", inv2)
labels["invoice_002_scanned.pdf"] = {"kind": "scanned_pdf", "invoice_number": "INV-2025-002",
    "invoice_date": "2025-02-01", "supplier_name": "Beta Trading GmbH", "customer_name": "Initech LLC",
    "subtotal": 750.00, "tax": 142.50, "total": 892.50, "currency": "EUR"}
labels["invoice_002_image.png"] = {"kind": "image", "invoice_number": "INV-2025-002",
    "invoice_date": "2025-02-01", "supplier_name": "Beta Trading GmbH", "customer_name": "Initech LLC",
    "subtotal": 750.00, "tax": 142.50, "total": 892.50, "currency": "EUR"}

# multi-page: invoice fields on page 1, continuation items page 2 (single invoice record)
page1 = invoice_text("INV-2025-003", "2025-03-10", "Gamma Logistics", "Umbrella Inc",
                     [("Freight", 1, 400.00, 400.00)], 0, 0, 0)  # totals patched below in text form
page1 = "\n".join([l for l in page1.splitlines() if not l.startswith(("Subtotal", "Tax:", "Total"))])
make_multipage(OUT / "invoice_003_multipage.pdf",
               [page1 + "\n\nSubtotal: $1,400.00\nTax: $140.00\nTotal: $1,540.00\nCurrency: $",
                "Freight surcharge  1 x 1000.00 = 1000.00\n(Page 2 continuation)"])
labels["invoice_003_multipage.pdf"] = {"kind": "multipage_pdf", "invoice_number": "INV-2025-003",
    "invoice_date": "2025-03-10", "supplier_name": "Gamma Logistics", "customer_name": "Umbrella Inc",
    "subtotal": 1400.00, "tax": 140.00, "total": 1540.00, "currency": "USD"}

# missing tax field + wrong total (arithmetic inconsistency) -> validation must flag
inv4 = invoice_text("INV-2025-004", "2025-04-05", "Delta Office Supplies", "Hooli",
                    [("Paper Ream", 4, 50.00, 200.00)], 200.00, 0, 999.00, omit_tax=True)
make_pdf(OUT / "invoice_004_missing_and_wrong_total.pdf", inv4)
labels["invoice_004_missing_and_wrong_total.pdf"] = {"kind": "digital_pdf_missing_fields",
    "invoice_number": "INV-2025-004", "invoice_date": "2025-04-05",
    "supplier_name": "Delta Office Supplies", "customer_name": "Hooli",
    "subtotal": 200.00, "tax": None, "total": 999.00, "currency": "USD",
    "expected_validation": ["missing_tax", "total_arithmetic"]}

# exact duplicate of invoice_001 (same number/supplier/date/total)
make_pdf(OUT / "invoice_001_duplicate.pdf", inv1)
labels["invoice_001_duplicate.pdf"] = {"kind": "duplicate_pdf", "invoice_number": "INV-2025-001",
    "invoice_date": "2025-01-15", "supplier_name": "Acme Supplies Ltd", "customer_name": "Globex Corporation",
    "subtotal": 1000.00, "tax": 100.00, "total": 1100.00, "currency": "USD",
    "expected_duplicate": True}

# spreadsheets: register sheet matches INV-2025-001 exactly; second row mismatches total (1150 vs 1100);
# second sheet holds INV-2025-003
import openpyxl
wb = openpyxl.Workbook()
ws = wb.active
ws.title = "Register"
headers = ["Invoice Number", "Invoice Date", "Supplier", "Customer", "Subtotal", "Tax", "Total", "Currency"]
ws.append(headers)
ws.append(["INV-2025-001", "2025-01-15", "Acme Supplies Ltd", "Globex Corporation", 1000.00, 100.00, 1100.00, "USD"])
ws.append(["INV-2025-001", "2025-01-15", "Acme Supplies Ltd", "Globex Corporation", 1000.00, 100.00, 1150.00, "USD"])
ws2 = wb.create_sheet("January Summary")
ws2.append(headers)
ws2.append(["INV-2025-003", "2025-03-10", "Gamma Logistics", "Umbrella Inc", 1400.00, 140.00, 1540.00, "USD"])
wb.save(OUT / "financial_register.xlsx")
labels["financial_register.xlsx"] = {"kind": "excel_register", "sheets": 2,
    "rows": [{"invoice_number": "INV-2025-001", "total": 1100.00, "match_with": "invoice_001_digital.pdf"},
             {"invoice_number": "INV-2025-001", "total": 1150.00, "match_with": "invoice_001_digital.pdf",
              "expected_verification": "partial/mismatch on total"}]}

with open(OUT / "financial_register.csv", "w", newline="") as f:
    w = csv.writer(f, delimiter=";")
    w.writerow(headers)
    w.writerow(["INV-2025-002", "2025-02-01", "Beta Trading GmbH", "Initech LLC", 750.00, 142.50, 892.50, "EUR"])
labels["financial_register.csv"] = {"kind": "csv_register",
    "rows": [{"invoice_number": "INV-2025-002", "total": 892.50, "match_with": "invoice_002_scanned.pdf"}]}

with open(OUT / "ground_truth.json", "w") as f:
    json.dump({"synthetic": True,
               "note": "All files in sample_data are SYNTHETIC, generated by scripts/generate_sample_data.py",
               "labels": labels}, f, indent=2)
print(f"Generated {len(labels)} labeled synthetic documents in {OUT}")
