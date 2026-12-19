# Recorded Walkthrough - Script (5-8 minutes)

> **Status: RECORDED — [`docs/walkthrough.mp4`](walkthrough.mp4)** (376.8 s / 6 min 17 s,
> 1920x1080, 30 fps, H.264 + AAC voiceover, 92,309,691 bytes / 88.0 MiB, SHA-256
> `d41c7a36def86702a5e29a847189bcd648f180efbbbea3f7f725610af552e763`). Follows the script below, using only real footage,
> screenshots, terminal output, and report content captured from a fresh local run of the current
> application (frontend `localhost:3010` -> backend `localhost:8010`, fresh SQLite DB, inline
> worker, `rule_based` extraction, `hashing` embeddings). The video is composed with Remotion in
> [`walkthrough-video/`](../walkthrough-video/). The clean-room setup below was re-verified on
> 2026-12-18 (55 backend tests, 8 Playwright tests, 8/8 evaluation docs).

## Setup before recording (2 min, off-camera)
```bash
# Terminal 1 - backend (from repo root)
cd backend
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000

# Terminal 2 - frontend (from repo root)
cd frontend
npm install
npm run dev
```
Open http://localhost:8000/docs and http://localhost:3000 in the browser. Ensure `sample_data/`
contains the committed synthetic files (regenerate with `python scripts/generate_sample_data.py` if needed).

## Script
1. **(0:00) Overview** - Dashboard screen. *"This is a document-intelligence system."*
   Point at totals/success-rate/activity chart (real numbers from API). Screenshot: dashboard.
2. **(0:45) Upload** - Upload page: add `sample_data/invoice_001_digital.pdf`,
   `invoice_002_scanned.pdf`, `invoice_002_image.png`, `financial_register.xlsx`,
   `financial_register.csv` and upload. Show batch accepted/queued state. Screenshot: upload results.
3. **(1:45) Processing** - Documents list: statuses flip queued -> completed. Jobs page: durations.
   Open scanned PDF: page shows `ocr_rapidocr` extraction method (or `ocr_tesseract` in Docker).
   Screenshot: jobs table. *Say: "Scanned pages are detected and OCR'd page-by-page; corrupt files
   fail in isolation (a renamed .txt is rejected at upload)."*
4. **(2:45) Invoice intelligence** - Open INV-2025-001: all fields, line items, confidence,
   source references (page numbers). Screenshot. Mention null-not-invented behavior.
5. **(3:30) Validation** - Open `invoice_004_missing_and_wrong_total.pdf`: missing tax + total
   arithmetic flagged invalid; manual-review queue shows it. Dashboard duplicate count includes the
   planted duplicate. Screenshot: validation center.
6. **(4:15) Cross-verification** - Verification screen: A=`invoice_001_digital.pdf`,
   B=`financial_register.xlsx` -> run: matching row = match; the register's 1150 row surfaces the
   total mismatch with difference. Also try A only (auto-match). Screenshot: field-comparison table.
7. **(5:15) Manual correction** - Invoice INV-2025-004 -> Correct values: fix total/tax -> Save.
   Show original (999.00) vs corrected (220.00) in history; validation reruns. Screenshot:
   correction history.
8. **(6:15) Search** - Search "Acme" (keyword, snippet shown), then semantic "supplier payments".
   Screenshot. (The recorded demo also explains semantic fallback to keyword when embeddings are unavailable.)
9. **(7:00) API + quality** - `/docs` OpenAPI page (brief scroll). Terminal: `pytest backend/tests -q`
   -> 55 passed. Open `docs/EVALUATION_REPORT.md`: measured field accuracy, OCR success, timings,
   limitations. Close on `docs/architecture.svg`. Screenshot: pytest output + evaluation results.

### What the recorded video actually contains (376.8 s, 11 chapters)
| # | Chapter | Real source material used |
|---|---|---|
| 1 | Title | Fresh-run metrics (`8/8` processed, `10` invoices, `55` backend tests, `100%` success) + live dashboard/validation screenshots |
| 2 | Overview | `01_dashboard_top.png`, `01_dashboard_lower.png` (8 docs, 10 invoices, 7 validation issues, 6 duplicates, jobs by type) |
| 3 | Upload | `upload_flow.webm` real browser flow (file selection + batch results) + `02_upload_results.png` (9 files selected, 8 accepted, 1 rejected: `corrupt_invoice.txt`; selected state also captured in `02_upload_selected.png`) |
| 4 | Processing | `processing_flow.webm` + `03_documents_completed.png`, `03_jobs.png`, `03_scanned_pdf_top.png` (`OCR RapidOCR`, 7.33 s job) |
| 5 | Invoice intelligence | `04_invoice_001_top.png`, `04_invoice_001_line_items.png` (fields, confidence, 2 line items, source references, original raw JSON) |
| 6 | Validation Center | `07_invoice_004_initial.png` (subtotal+tax=200.00 != total=999.00, missing tax), `05_validation_center.png`, `07_review_queue.png` (7 awaiting review, 2 validation problems, 6 duplicates) |
| 7 | Cross-verification | `verification_flow.webm`, `06_verification_result.png` (INV-2025-001 vs register: full match, score 1.00), `06_verification_mismatch.png` (INV-2025-004 vs best candidate INV-2025-001: partial, total 999.00 vs 1100.00, diff -101.00, tax missing on one side) + measured `1100.00 -> match` / `1150.00 -> mismatch` evaluation checks from `docs/EVALUATION_REPORT.md` |
| 8 | Manual correction | `correction_flow.webm`, `07_invoice_004_saved.png` (Tax 20.00, Total 220.00, Valid), `07_invoice_004_history.png` (Total 999.00 -> 220.00, Tax null -> 20.00, by `ui-reviewer`) |
| 9 | Search | `search_flow.webm`, `08_search_keyword.png` ("Acme" -> 3 results), `08_search_semantic.png` ("supplier payments" -> 10 ranked chunks) |
| 10 | API & Quality | `09_api_docs.png` (live `/docs`), real clean-room terminal facts (`pytest_output.txt`: 55 passed, 1 warning in 40.80s; Playwright E2E 8 passed in 26.2s; fresh pip install / migrations / build exit 0), `09_eval_report_outcomes.png` (rendered `docs/EVALUATION_REPORT.md`), measured metrics tiles (8/8, 48/48, 6/6, 2/2, 3/3, 2/2, 2/2, 2.00 s/doc) with explicit NOT MEASURED list |
| 11 | Scope, architecture & close | `docs/EVALUATION_REPORT.md` limitations (synthetic data, RapidOCR vs Tesseract, rule_based vs live LLM, no 1,000-page load test, Docker/pgvector unmeasured) + `docs/architecture.svg` + repo documentation index |

All footage in the video comes from a **fresh walkthrough instance** (not the earlier demo DB): 8
accepted documents (5 PDF, 1 image, 1 XLSX, 1 CSV) plus 1 rejected `.txt`, processed completely.
The browser capture script is [`walkthrough-video/scripts/capture.cjs`](../walkthrough-video/scripts/capture.cjs);
raw assets are in [`walkthrough-video/public/captures/`](../walkthrough-video/public/captures/);
narration/voiceover specs are in [`walkthrough-video/scripts/narration.json`](../walkthrough-video/scripts/narration.json)
and generated Windows SAPI WAVs in `walkthrough-video/public/audio/`; the Remotion composition is in
[`walkthrough-video/src/`](../walkthrough-video/src/). The original clean-room test run also logged
**55 passed, 1 warning in 54.11s** with `-v --durations=5` in `docs/TESTING_REPORT.md`; the video's
terminal card uses this capture run's recorded `pytest -q` output (`55 passed, 1 warning in 40.80s`).

## Screenshot checklist
- [x] dashboard (`01_dashboard_top.png`, `01_dashboard_lower.png`)
- [x] upload results (`02_upload_selected.png`, `02_upload_results.png`, `upload_flow.webm`)
- [x] jobs (`03_jobs.png`, `processing_flow.webm`)
- [x] scanned-PDF OCR page detail (`03_scanned_pdf_top.png`)
- [x] invoice detail (`04_invoice_001_top.png`, `04_invoice_001_line_items.png`)
- [x] validation center (`05_validation_center.png`, `07_invoice_004_initial.png`, `07_review_queue.png`)
- [x] verification mismatch table (`06_verification_result.png`, `06_verification_mismatch.png`, `verification_flow.webm`)
- [x] correction history (`07_invoice_004_saved.png`, `07_invoice_004_history.png`, `correction_flow.webm`)
- [x] search results (`08_search_keyword.png`, `08_search_semantic.png`, `search_flow.webm`)
- [x] /docs (`09_api_docs.png`)
- [x] pytest (`pytest_output.txt` rendered in the clean-room terminal scene)
- [x] evaluation report (`09_eval_report_outcomes.png`, `09_eval_report_limitations.png`, metrics scene)
- [x] architecture (`docs/architecture.svg` rendered in the closing chapter)

## Reproduce the video
```bash
cd walkthrough-video
npm install
# optional: re-capture from a running fresh walkthrough instance (frontend :3010 -> backend :8010)
node scripts/capture.cjs
# optional: regenerate narration WAVs (Windows SAPI voice) + timeline
pwsh -NoProfile -File scripts/tts.ps1
node scripts/make_timeline.cjs
# render 1920x1080 @ 30fps H.264 MP4 to out/walkthrough.mp4
npx remotion render src/index.ts Walkthrough out/walkthrough.mp4 --codec=h264 --crf=20 --concurrency=4
```
