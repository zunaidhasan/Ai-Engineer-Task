# Final Gap Analysis — Independent Senior QA Audit

Reviewer role: independent senior QA engineer.
Method: full source inspection of every backend module (`backend/app/**`, `backend/alembic/**`, `docker-compose.yml`), every frontend route and helper (`frontend/app/**`, `frontend/components/**`, `frontend/lib/api.ts`), and runtime probes against the live pipeline and Next.js build — compared directly against the original **AI-Powered Document Intelligence System** assignment (Tasks 1–7, Technology Requirements, Deliverables).

Date: 2026-12-18 (current working tree audit after commit `f93906c` and uncommitted frontend UI refactor).

---

## Executive Summary

Earlier commit `f93906c` resolved an initial set of gaps (retry idempotency, empty-pair verification, streaming upload caps, delete cleanup, SQL-level amount filters, document list statuses, correction no-op filtering). However, auditing the **entire current repository** uncovered **3 new Critical** and **4 new High-priority** gaps (plus Medium/Low items) across spreadsheet date serialization, pipeline error recovery, line-item and duplicate correction integrity, upload magic-byte bypasses, cross-verification pairing & history display, disconnected frontend search/history/pagination features, PostgreSQL enum portability, Docker worker configuration, and broken E2E tests.

All Critical and High-priority gaps identified in this audit have been fixed and verified with automated backend regression tests (**52 passed at the time of the Pass 2 audit; 55 passed in the final clean-room audit - see Section 5**) and live Playwright E2E tests (**8 passed**).

---

## 1. Critical Gaps Identified (with Evidence)

### C1 — Excel `datetime` cells crash JSON persistence and leave jobs permanently stuck in `processing`
- **Evidence (runtime + code):**
  - Uploading an `.xlsx` containing standard Excel date cells (`datetime.datetime(2025, 5, 1)`) failed during `db.flush()` with `TypeError: Object of type datetime is not JSON serializable` (`DocumentPage.rows` / `Invoice.raw_values` in `backend/app/services/pipeline.py:181`).
  - `backend/app/processors/excel_processor.py:9-15` `_clean()` left `datetime.datetime`/`datetime.date` objects untouched, and `extraction/provider.py:52` `normalize_date()` returned `None` for `"2025-01-15 00:00:00"`.
  - Worse, `pipeline.py:202-212` `except Exception` did **not** call `db.rollback()` before setting `doc.status = DocStatus.failed`, causing `PendingRollbackError` in `finally:` and leaving `documents.status` and `processing_jobs.status` permanently stuck at `"processing"` with `error_message: None`.
- **Impact:** Breaks Task 1/4 spreadsheet ingestion for real-world Excel dates and corrupts job state on any DB/serialization failure.
- **Fix applied:**
  - `excel_processor.py`: `_clean()` now converts `datetime`, `date`, `time`, `Decimal`, and `bytes` into JSON-safe strings, and applies `_clean()` to `.xls` (`CalamineWorkbook`) rows as well.
  - `extraction/provider.py`: `normalize_date()` now handles `date`/`datetime` objects and `"YYYY-MM-DD HH:MM:SS"` timestamps.
  - `services/pipeline.py`: `except Exception` now calls `db.rollback()` and reloads `doc`/`job` before persisting `failed` state and `processing_failed` history.

### C2 — Line-item edits duplicate rows, and manual corrections wipe `duplicate` flags & stale `invoice_number_normalized`
- **Evidence (runtime + code):**
  - `PATCH /api/v1/invoices/{id}` (`backend/app/api/routes.py:328-350`) matched `body.line_items` only by `existing.description == li.description`. Editing a line item's description (which is editable in `frontend/app/invoices/[id]/page.tsx`) silently inserted a **new 3rd `InvoiceLineItem`** (`2 -> 3` in runtime probe) while leaving the old item untouched, emitted no `ManualCorrection` row, omitted `tax`/`description` from line-item audit snapshots, and validated `inv.line_items` before `db.flush()`.
  - `routes.py:353` deleted **all** `ValidationError` rows for `inv.id` (including `rule="duplicate"`) without re-running `detect_duplicate`, turning `requires_manual_review` to `False` even while `duplicate_status` remained `"confirmed"`.
  - `routes.py:326` updated `inv.invoice_number` without updating `inv.invoice_number_normalized`.
  - `POST /api/v1/validation/run` (`routes.py:392-403`) preserved `rule="duplicate"` errors in DB but omitted `missing_fields` and `requires_manual_review` updates.
- **Impact:** Corrupts invoice line items, destroys duplicate audit visibility after manual edits, and breaks Task 3/4/6 correction integrity.
- **Fix applied:**
  - Added optional `id` to `LineItemIn` (`schemas/schemas.py`), preserved `li.id` in `frontend/app/invoices/[id]/page.tsx` (`beginEdit`/`collectChanges`), and updated `correct_invoice` to match by `id` first and record full `{description, quantity, unit_price, tax, amount}` audit snapshots.
  - Extracted shared `_recompute_invoice_validation(db, inv)` in `routes.py` used by both `PATCH /invoices/{id}` and `POST /validation/run`: flushes session changes, re-runs `validate_invoice` + `detect_duplicate`, updates `invoice_number_normalized`, `validation_status`, `duplicate_status`, `missing_fields`, and `requires_manual_review`.

### C3 — Uncommitted frontend UI refactor broke the Playwright E2E suite
- **Evidence (artifact + code):**
  - `frontend/test-results/.last-run.json` recorded `"status": "failed"`.
  - `frontend/app/upload/page.tsx:11` added `"Queued for processing"` in the sidebar step card, causing `frontend/tests/workflow.spec.ts:10` (`getByText(/Queued/)`) to fail with a Playwright strict-mode violation (2 matching DOM elements).
- **Fix applied:** Fixed `workflow.spec.ts` to match the status badge (`getByText("Queued", { exact: true }).first()`) and expanded E2E coverage from 5 to 8 tests.

---

## 2. High-Priority Gaps Identified (with Evidence)

### H1 — Upload magic-byte bypass on tiny malformed files & binary payloads disguised as CSV
- **Evidence (runtime + code):**
  - `backend/app/core/security.py:71` checked `len(head) >= 4` before verifying magic bytes. Uploading a 2-byte `evil.pdf` (`b"MZ"`) returned `202 Accepted`.
  - Uploading a binary `.exe` header (`b"MZ\x90\x00..."`) renamed to `evil.csv` returned `202 Accepted` because `.csv` had no binary check and `CSVProcessor` fell back to `latin-1`.
- **Impact:** Security validation bypass (Task 1 / §12).
- **Fix applied:** `validate_magic()` in `core/security.py` now rejects any `MAGIC`-listed extension whose header does not start with the expected magic prefix regardless of byte length, and rejects `.csv` uploads containing NUL (`\x00`) bytes.

### H2 — Cross-verification pairs wrong register row, omits invoice numbers from history, and crashes 500 on missing `document_b_id`
- **Evidence (runtime + code):**
  - `routes.py:428-435`: When verifying `document_a` against a multi-row `document_b`, `if best is None or r["verification_status"] == "match":` locked onto the first unrelated row (`INV-OTHER`, `mismatch`) instead of row 2 (`INV-2025-001`, `partial` total discrepancy 1150 vs 1100).
  - `routes.py:489`: `GET /verification/results` called `_verif_out(r)` with `a=None, b=None`, returning `invoice_number_a: null, invoice_number_b: null` for every row — causing `frontend/app/verification/page.tsx` to display `—` in history.
  - `routes.py:426`: Nonexistent `document_b_id` was not checked before inserting into `CrossVerification`, triggering a `500 Internal Server Error` (`FOREIGN KEY constraint failed`).
  - `frontend/app/verification/page.tsx:25`: `docsQ` did not poll while documents were still `queued`/`processing`, leaving newly uploaded documents stuck in `(Processing)` in the dropdown.
- **Fix applied:**
  - `routes.py`: Explicit-pair verification now validates both `document_a_id` and `document_b_id` (404 when missing) and selects the best candidate using `score_candidate()` (with `"match"` tiebreak), recording `match_score` and `match_basis`.
  - `GET /verification/results` batch-loads referenced `Invoice` records so `invoice_number_a` and `invoice_number_b` are populated.
  - `frontend/app/verification/page.tsx` now polls `docsQ` every 2s while any document is `queued` or `processing`.

### H3 — Disconnected frontend capabilities (Search filters, Invoice filters, Document History/Delete/Retry, Pagination)
- **Evidence (code):**
  - Task 5 requires keyword-based filtering and semantic search, and the backend implements `supplier`, `file_type`/`doc_type`, `status`, `date_from`, `date_to`, `min_total`, `max_total`, yet `frontend/app/search/page.tsx` and `semanticSearch()` in `frontend/lib/api.ts:63` exposed **zero** filters.
  - `getDocHistory()` (`lib/api.ts:51`) and `deleteDoc()` (`lib/api.ts:52`) were completely unused across all `frontend/app/` pages. `/documents/[id]` had no audit history view, no inline retry on failed jobs, and no delete action.
  - `/invoices` omitted `duplicate_status`, `date_from`, `date_to`, `min_total`, `max_total` filters; `/documents` omitted `file_type` filter; both hardcoded `page=1, pageSize=100` with no pagination controls; `/jobs` showed raw UUID prefixes instead of filenames.
- **Fix applied:**
  - Wired all backend search filters into `frontend/lib/api.ts` and `frontend/app/search/page.tsx` (both keyword and semantic modes, plus source page/sheet badges on semantic hits).
  - Connected `getDocHistory`, `retryJob`, and `deleteDoc` (with confirmation) on `frontend/app/documents/[id]/page.tsx`.
  - Added `file_type` filter + pagination on `/documents`, date/amount/duplicate filters + pagination on `/invoices`, optional correction `note` input on `/invoices/[id]`, and document `filename` display on `/jobs`.

### H4 — PostgreSQL `Enum` vs Alembic `String` mismatch and Docker Celery worker missing env config
- **Evidence (code):**
  - `backend/app/models/models.py:42,81,82` defined `Enum(DocStatus)` / `Enum(JobType)` / `Enum(JobStatus)` without `native_enum=False`, while `backend/alembic/versions/0001_initial_schema.py:18,37` created `String(32)`/`String(16)` columns without PostgreSQL `CREATE TYPE`.
  - `docker-compose.yml:45-58` omitted `LLM_*`, `EMBEDDING_*`, `MONEY_TOLERANCE`, `OCR_*`, and `JOB_TIMEOUT_SECONDS` from the `worker` service (where `run_document_job` executes in Celery mode) and omitted `db: condition: service_healthy` from `worker.depends_on`.
- **Fix applied:**
  - `models.py` now uses `Enum(..., native_enum=False, length=...)`, matching `0001_initial_schema.py` across SQLite and PostgreSQL.
  - `docker-compose.yml` now forwards all runtime settings to both `backend` and `worker` and orders `worker` after healthy `db`.

---

## 3. Medium & Low Gaps

### Fixed in this pass
- **M1 (`OCR_LANG` & TIFF deadline & `.xls` cleanup):** `ocr_processor.py` now defaults `lang` from `get_settings().ocr_lang`; `image_processor.py` now enforces `deadline` per TIFF frame; `excel_processor.py` applies `_clean()` to `.xls` rows.
- **M2 (`_llm_extract` prompt isolation & normalization):** `_llm_extract()` now separates `system` instructions from untrusted document text (`user` role), loads `field_normalization.md` and `ambiguity_detection.md` rules, strips markdown JSON fences, and normalizes money/dates via `parse_money`/`normalize_date` without inventing values.
- **M8 (Correction history order):** `Invoice.corrections` in `models.py` now orders by `ManualCorrection.created_at.desc()`, matching the UI's `"newest first"` label.

### Remaining Known Limitations (documented honestly)
| ID | Severity | Limitation | Context / Next Step |
|---|---|---|---|
| M3 | Medium | No authentication or per-IP rate limiting | Out of scope for local single-user demo; add API-key/OIDC + reverse-proxy rate limiting before multi-user deployment |
| M4 | Medium | Route handlers return dicts rather than explicit Pydantic `response_model`s | OpenAPI schema is less strict; safe follow-up refactor |
| M5 | Medium | Merged Excel cells: anchor value only, non-anchor cells stay `None` | `openpyxl` `read_only=True` trades merge-range lookup for bounded memory |
| M6 | Medium | PDF `page.find_tables()` tables are stored on `DocumentPage.tables` but not parsed by `rule_based_extract`; 2 prompts (`table_extraction.md`, `document_classification.md`) are reference templates not invoked at runtime | Enable `LLM_PROVIDER=openai_compatible` or extend `rule_based_extract` for complex table-only PDFs |
| M7 | Medium | Semantic search uses JSON embeddings cosine-scored in Python (≤2,000 chunks) and returns chunk-level hits | Portable across SQLite & Postgres; migrate `document_chunks.embedding` to native pgvector `vector` + ANN index at large scale |
| L1 | Low | Walkthrough video (`docs/WALKTHROUGH_SCRIPT.md`) is scripted, not recorded | Manual recording step for presenter |
| L2 | Low | Docker Compose runtime, Tesseract binary, live LLM API, and 1,000-page load benchmark not executed on this Windows host | Native PostgreSQL 16.4 migrations + runtime upload and Redis/Celery transport were verified in the final audit; Docker Compose itself, Tesseract, live LLM API, and load benchmark remain NOT MEASURED (see `docs/SUBMISSION_CHECKLIST.md`) |
| L3 | Low | No `pytest-cov` line-coverage report | `pytest-cov` not installed; test counts and scenarios reported directly |
| L4 | Low | Light theme only; hand-rolled Tailwind primitives in `components/ui.tsx` | Dark theme optional in spec |

---

## 4. Verification After Fixes (Measured, 2026-12-18)

- `python -m pytest backend/tests -v` → **52 passed at Pass 2** (44 prior tests + 8 new regression tests in `backend/tests/test_regressions.py`); after the final clean-room audit the suite is **55 passed**.
- `frontend: npm run build` → compiled cleanly (all 13 Next.js routes).
- Playwright E2E (`frontend/tests/workflow.spec.ts`) against live FastAPI (`uvicorn` inline mode, temp SQLite) + production Next.js server → **8 passed** (17.8s), covering upload, processing, documents list + audit history, invoice detail + scalar & line-item corrections, validation center, search filters + semantic search, cross-verification history with invoice numbers, and job monitoring filters.

### Historical Baseline (Commit `f93906c` Fixes Already Retained)
All fixes from the prior pass remain in place and regression-tested: C1 (idempotent job retry with `artifacts_archived` snapshots), H1 (no false match on empty verification pairs -> `no_comparable_data`), H2 (1 MiB chunked upload streaming + 50-file batch cap), H3 (delete removes dependent verification/validation/history rows + SQLite FK pragma), H4 (SQL-level search & invoice filters), H5 (`extraction_status` & `validation_status` on `/documents`), H6 (changed-only correction audit + 422 on invalid money/date), M9 (security headers), L1 (`lifespan`), L5 (unused `pandas` removed).

---

## 5. Final Clean-Room Submission Audit (2026-12-18)

A fresh copied workspace (excluding `.git`, venv, `node_modules`, `.next`, databases, storage, caches)
was used to re-run the README flow and all checks. Findings fixed in the working tree:
- `backend/requirements.txt`: replaced non-existent/conflicting pins (`PyMuPDF==2.2`,
  `rapidocr-onnxruntime==1.2.3`, `python-calamine==0.11.0`, `numpy==2.2.6`,
  `opencv-python==4.12.0.88`) after clean `pip install` failures (`ResolutionImpossible` on
  numpy/opencv, duplicate headless/non-headless OpenCV).
- `README.md`: `alembic upgrade head` is documented before first `uvicorn` start (starting without it
  auto-creates tables and makes the later Alembic command fail with "table documents already exists");
  stale test counts/notes corrected.
- Alembic: `0002_validation_error_text` switched to batch mode because SQLite rejects raw
  `ALTER COLUMN`; new `0003_model_indexes` creates all model-declared indexes (18) and renames the
  ad-hoc invoice-number index. Fresh SQLite and PostgreSQL 16.4 `upgrade -> check -> downgrade ->
  upgrade` all exit 0; PostgreSQL runtime upload smoke passes.
- Diagrams: quoted Mermaid edge label containing parentheses in `docs/architecture.mmd`; XML-escaped
  special characters (`&`, Unicode) in `scripts/make_architecture_svg.py` / `docs/architecture.svg`;
  both Mermaid diagrams and the SVG render in headless Chromium with 0 errors.
- Docs: corrected `DATABASE_SCHEMA.md` (3 migrations, TEXT types, complete columns/relationships,
  18 indexes, measured PG verification), `TESTING_REPORT.md`, `WALKTHROUGH_SCRIPT.md` (55 tests),
  and added `docs/SUBMISSION_CHECKLIST.md`.

Measured final clean-room results: **55 pytest passed** (54.11s), **8 Playwright E2E passed**
(26.2s, clean `npm run dev`), `npm run build` exit 0, `scripts/evaluate.py` exit 0
(8/8 docs, 48/48 fields, 6/6 invoices, OCR 2/2, avg 2.00s/doc), Redis+Celery upload smoke completed.
Not run: Docker Compose containers, Tesseract binary path, live LLM/embedding API, pgvector ANN,
1,000-page/load benchmark, walkthrough video recording. See `docs/SUBMISSION_CHECKLIST.md`.
