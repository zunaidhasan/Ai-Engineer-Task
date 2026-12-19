# Testing Report

All results below are from real runs on 2026-12-18, including a final clean-room run from a copied
workspace that excluded `.git`, `node_modules`, `.next`, virtualenvs, databases, storage, and caches.
Clean-room host: Windows, Python 3.13.5, Node v22.18.0, npm 11.4.2.

## Clean-room setup (README verification)
Steps executed exactly as documented in `README.md`:
- Fresh `venv` + `pip install -r backend/requirements.txt`: exit 0, 66 packages installed.
- `cd backend && alembic upgrade head`: exit 0. `alembic check`: "No new upgrade operations detected." (exit 0).
- `uvicorn app.main:app --reload --port 8000`: `/api/v1/health` returned
  `{"status":"ok","database":"ok","worker_mode":"inline","llm_provider":"rule_based","embedding_provider":"hashing","version":"1.0.0"}`.
- API upload of `sample_data/invoice_001_digital.pdf`: HTTP 202, document `completed`, extracted
  `INV-2025-001`, total `1100.00`, `validation_status=valid`, 2 line items.
- `cd frontend && npm install`: exit 0. `npm run dev`: ready on `:3000`; `/upload` returned HTTP 200.
- `python scripts/generate_sample_data.py` (clean copy): exit 0, regenerated the 8 labeled synthetic files.

Fresh-install fixes made during the final audit: `backend/requirements.txt` now pins
`PyMuPDF==2.2`, `rapidocr-onnxruntime==1.2.3`, `python-calamine==0.11.0`, `numpy==2.2.6`, and
`opencv-python==4.12.0.88` (the previous pins had no matching distributions, conflicted with
`opencv-python-headless`, or installed two OpenCV variants).

## Backend (pytest) - measured
Command (clean venv, clean copied repo): `python -m pytest backend/tests -v --durations=5`
Result: **55 passed, 1 warning in 54.11s** (the warning is Starlette's `TestClient`/`httpx`
deprecation notice, not a test failure).

Coverage by file:
- `test_processors.py` (7): digital PDF, multi-page PDF, scanned-PDF OCR (RapidOCR on this host;
  Tesseract preferred when binary present), image OCR, corrupt PDF graceful failure, multi-sheet
  Excel with row refs, semicolon CSV delimiter detection.
- `test_extraction_validation.py` (11): full-field rule-based extraction, null-not-invented semantics,
  date ambiguity (`03/04/2025` -> null), money parsing, total/subtotal/line arithmetic (Decimal),
  required + negative checks, duplicate confirmed/probable, cross-verification match/mismatch/missing.
- `test_api.py` (9): health; upload -> process -> invoice -> validation flow incl. duplicate flagging;
  batch partial success with a corrupt file isolated; unsupported `.exe` and empty file -> 422;
  manual correction preserving original value + history; keyword + semantic search; verification
  endpoint (PDF vs XLSX register); job retry attempt increment; dashboard stats.
- `test_regressions.py` (28, added across QA Pass 1, Pass 2, and the final submission audit):
  retry idempotency & archive events; empty/sparse cross-verification (`no_comparable_data`/`partial`);
  delete removes verification rows + file; amount-range & date filters on `/invoices` and `/search`
  incl. 422 on bad numbers; document-level extraction/validation statuses; changed-only correction
  audit + 422 on invalid money/date; batch cap 413; oversized upload cleanup; magic-byte mismatch,
  tiny malformed PDF/PNG & binary `.csv` rejection; Excel `datetime` cell serialization + pipeline DB
  rollback on error; line-item editing by ID without duplication; duplicate preservation & normalized
  number sync on correction/`/validation/run`; multi-row register cross-verification pairing &
  populated history invoice numbers + 404 on missing `document_b`; `_llm_extract` `user`/`system`
  prompt separation & fenced JSON coercion; TIFF `ImageProcessor` deadline check; security headers;
  `/documents/{id}/history`; `OCR_ENABLED=false` toggle; `validation_errors.expected/actual` are
  SQLAlchemy `Text`; Alembic SQLite roundtrip test (`upgrade head` -> `check` -> `downgrade base` ->
  `upgrade head`, column types, and model-declared indexes).

Failure scenarios covered: corrupted PDF, empty file, unsupported extension, wrong magic bytes,
tiny malformed files, binary disguised as CSV, oversized upload (cap enforced while streaming),
batch too large, DB flush error rollback during processing, missing fields, wrong totals,
duplicate upload, OCR-engine absence, `OCR_ENABLED=false`, correction with invalid input,
all-empty cross-verification pair, nonexistent `document_b_id` (404), TIFF timeout, and
LLM-unavailable -> rule-based fallback (mocked HTTP call verified for prompt separation; live external
LLM call NOT MEASURED - no key on host).

## Frontend - measured
- `cd frontend && npm run build` in the clean copy: exit 0. Next.js produced 13 build entries
  (11 page routes plus `/_not-found` and `/icon.svg`).
- `npm run test:e2e` (Playwright, clean copied frontend using `npm run dev` against the clean backend
  on `:8000` in inline mode with a clean SQLite DB): **8 passed (26.2s)**.
  1. upload a PDF -> documents list -> invoice detail shows extracted invoice -> keyword search finds it;
  2. dashboard renders backend stats;
  3. validation center live-polls and shows the newly processed flagged invoice;
  4. manual correction persists scalar & line-item edits (description + amount) without `[object Object]`
     or duplicate rows, preserving the original in history;
  5. job monitoring status filter (Failed) works;
  6. search filters (supplier + min total) and semantic search mode work end-to-end;
  7. cross-verification (PDF vs Excel register) runs and displays invoice numbers in Verification History;
  8. document detail renders the Processing & audit history card (`getDocHistory`).
- Earlier pass also measured 8/8 Playwright tests against a production Next.js server (17.8s).

## Evaluation - measured
Command (clean venv, clean copied repo): `python scripts/evaluate.py` -> exit 0.
- Document processing success: **8/8**; field-level accuracy **48/48**; invoice-level exact match **6/6**.
- OCR success: **2/2** scanned/image documents; register rows recovered: **3/3**.
- Validation checks **2/2**; cross-verification checks **2/2**; average upload+process **2.00s/document**.
- Full measured output: `docs/EVALUATION_REPORT.md` (rewritten by the script).

## Database migrations - measured
- SQLite (fresh temp DB in clean copy): `upgrade head` -> `alembic check`
  ("No new upgrade operations detected") -> `downgrade base` -> `upgrade head`; all exit 0.
  Result: 10 application tables, 18 model-declared indexes, `validation_errors.expected/actual` type `TEXT`.
- PostgreSQL 16.4 (native portable server, fresh `docintel_finalcheck` DB): the same four Alembic
  commands all exit 0. Result: 10 application tables (+ `alembic_version`), 18 `ix_*` model indexes,
  `expected/actual` type `text`. Runtime smoke: `uvicorn` run against the migrated PostgreSQL DB
  returned health ok and completed `invoice_001_digital.pdf` as `INV-2025-001` (total 1100.00, valid).
- Celery + Redis transport path: native Redis DB 2 + Celery worker (`--pool=solo`) + API started with
  `WORKER_MODE=celery`; upload completed successfully (`INV-2025-001`, total 1100.00, valid,
  `extraction_provider=rule_based`); worker log shows `process_document` received and succeeded.
- Final-audit migration fixes: `0002_validation_error_text` now uses Alembic batch mode (raw
  `ALTER COLUMN` was rejected by SQLite); new `0003_model_indexes` creates all model-declared
  indexes and replaces the ad-hoc `ix_invoices_number` index name.
- Docker Compose itself (image builds, container networking/orchestration) was NOT RUN on this host
  because Docker is unavailable. See `docs/SUBMISSION_CHECKLIST.md`.

## Diagrams - measured
- `docs/architecture.mmd` and the ER diagram in `docs/DATABASE_SCHEMA.md` both parsed and rendered
  using Mermaid JS in headless Chromium with 0 page errors (final audit quoted an edge label
  containing parentheses).
- `docs/architecture.svg` is well-formed XML, rendered and visually inspected in Chromium, and is
  reproduced deterministically by `python scripts/make_architecture_svg.py` (final audit added XML
  escaping for `&` and special characters).

## Not measured / limitations
- **Tesseract OCR path**: Tesseract binary is absent on this host; RapidOCR was measured. The
  Tesseract code path is implemented and selected first when available, but was not executed here.
- **Live LLM / embedding provider**: no API key on the host; only the deterministic offline
  `rule_based` extractor and `hashing` embeddings were measured. HTTP prompt separation and JSON
  parsing were unit-tested with a mocked HTTP call.
- **pgvector ANN**: the current schema stores JSON embedding arrays and scores cosine similarity
  in Python; no pgvector extension/ANN index is created or measured.
- **Large-scale/performance**: no 1,000-page PDF or load test against thousands of documents was run.
- **Docker Compose runtime** and container image builds were not executed.
- **npm audit** after clean `npm install` reported 3 vulnerabilities (2 high, 1 critical) in
  `next@15.3.5`, `postcss`, and `sharp`; `npm audit` indicates a fix is available via `next@15.5.31`.
  This was recorded as a known issue and not changed during the verification audit.
