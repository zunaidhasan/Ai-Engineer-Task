# Recorded Walkthrough — Script (5–8 minutes)

> **Status: video NOT recorded.** This is the complete recording script + screenshot checklist for a
> human (or screen-recorder agent) to execute. Do not submit claiming a video exists; attach the
> recording after following this script.

## Setup before recording (2 min, off-camera)
```bash
# Terminal 1 — backend (from repo root)
cd backend && pip install -r requirements.txt && uvicorn app.main:app --reload --port 8000
# Terminal 2 — frontend
cd frontend && npm install && npm run dev
# Open http://localhost:8000/docs and http://localhost:3000 in the browser
```

## Script
1. **(0:00) Overview** — Dashboard screen. *"This is a document-intelligence system…"*
   Point at totals/success-rate/activity chart (real numbers from API). Screenshot: dashboard.
2. **(0:45) Upload** — Upload page: drag `sample_data/invoice_001_digital.pdf`,
   `invoice_002_scanned.pdf`, `invoice_002_image.png`, `financial_register.xlsx`,
   `financial_register.csv` together. Show batch accepted response. Screenshot: upload results.
3. **(1:45) Processing** — Documents list: statuses flip queued→completed. Jobs page: durations.
   Open scanned PDF: page shows `ocr_rapidocr` method (or `ocr_tesseract` in Docker).
   Screenshot: jobs table. *Say: "scanned pages are detected and OCR'd page-by-page; corrupt files fail in isolation (try dropping a renamed .txt → rejected)."*
4. **(2:45) Invoice intelligence** — Open INV-2025-001: all fields, line items, confidence,
   source references (page numbers). Screenshot.
5. **(3:30) Validation** — Open `invoice_004…`: missing tax + total arithmetic flagged invalid;
   manual-review queue shows it. Dashboard duplicate count = 1+ (the planted duplicate).
   Screenshot: validation center.
6. **(4:15) Cross-verification** — Verification screen: A=`invoice_001_digital.pdf`,
   B=`financial_register.xlsx` → run: matching row = match; the 1150 row surfaces the total
   mismatch with −50 difference. Also try A only (auto-match). Screenshot: field-comparison table.
7. **(5:15) Manual correction** — Invoice INV-2025-004 → Correct values: fix total/tax → Save.
   Show original (999.00, struck through) vs corrected (220.00) in history; validation rerun.
   Screenshot: correction history.
8. **(6:15) Search** — Search "Acme" (keyword, snippet shown), then semantic "supplier payments".
   Screenshot.
9. **(7:00) API + quality** — `/docs` OpenAPI page (brief scroll). Terminal: `pytest backend/tests -q`
   → 27 passed. Open `docs/EVALUATION_REPORT.md`: measured field accuracy, OCR success, timings,
   limitations. Close: architecture diagram (`docs/architecture.svg`).
   Screenshot: pytest output + evaluation results section.

## Screenshot checklist
- [ ] dashboard · [ ] upload results · [ ] jobs · [ ] scanned-PDF OCR page detail
- [ ] invoice detail · [ ] validation center · [ ] verification mismatch table
- [ ] correction history · [ ] search results · [ ] /docs · [ ] pytest · [ ] evaluation report
