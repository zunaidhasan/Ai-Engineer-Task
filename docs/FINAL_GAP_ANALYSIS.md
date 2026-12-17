# Final Gap Analysis — independent QA review

Reviewer role: independent senior QA. Method: source inspection of every backend module and
frontend route, plus runtime probes against the real API (not documentation claims).
Date: 2026-12-18. Baseline commit: `4361f56`.

## How each item was verified
Runtime probes used a throwaway SQLite DB + `TestClient` with the real pipeline
(`/tmp/opencode/qa_probe.py`), and direct source reads. Evidence strings below are actual outputs
or exact code excerpts, not estimates.

---

## CRITICAL

### C1 — Retry is not idempotent: reprocessing duplicates invoices and self-flags them
- **Evidence (runtime):** upload `invoice_001_digital.pdf` → `invoices before retry: 1`;
  `POST /jobs/{id}/retry` → 202; `invoices after retry: 2 | duplicate flags: ['none','confirmed']`.
- **Cause:** `run_document_job` never clears prior derived rows. `_persist_invoice` inserts a new
  `Invoice` on every run, and `existing_invoices` still contains the previous run's invoice, so the
  new copy is flagged as its own duplicate.
- **Impact:** violates acceptance criterion "Failed jobs can be reprocessed" and §13
  "Idempotent processing where practical". Corrupts dashboard counts, duplicate metrics, and search.
- **Fix:** purge/archive derived artifacts (pages, invoices + children, chunks) before reprocessing;
  keep an audit snapshot in `processing_history`.

---

## HIGH

### H1 — Cross-verification reports "match" for two invoices with no comparable data
- **Evidence (runtime):** `compare_pair(ExtractedInvoice(), ExtractedInvoice(), 0.01)` →
  `verification_status: "match"`.
- **Cause:** `compare_pair` sets `overall = "match"` whenever no field is `mismatch` and none is
  `missing_one`; the all-`missing_both` case falls through to "match".
- **Impact:** violates "Do not automatically assume that two documents belong together" and
  produces false-positive matches on sparse/OCR-empty invoices.
- **Fix:** require ≥1 actual `match`; introduce `no_comparable_data` status, flagged for review.

### H2 — Upload reads whole file into RAM before enforcing the size limit; batch count unbounded
- **Evidence (code):** `routes.py:67` `data = await file.read()` then `validate_upload(..., max_bytes)`;
  `upload_batch(... files: list[UploadFile] = File(...))` with no count cap.
- **Impact:** a large or many-file upload can exhaust API memory before validation — contradicts
  §13 bounded-memory requirement and is a trivial DoS vector (§12).
- **Fix:** stream to disk in 1 MiB chunks with a hard byte cap, compute SHA-256 incrementally,
  validate magic bytes from a bounded head, cap batch file count.

### H3 — Deleting a document leaves dangling cross-verification records
- **Evidence (runtime):** 2 verification rows created; after `DELETE /documents/{id}` →
  `dangling rows: 2 -> 992e309d-…` (document no longer exists).
- **Cause:** `CrossVerification` has FKs to `documents` but no ORM cascade and the delete handler
  only removes the `Document`.
- **Impact:** `GET /verification/results` serves references to non-existent documents; data
  integrity + §12 retention/deletion requirement.
- **Fix:** explicitly delete dependent verification/validation rows; enable SQLite FK pragma.

### H4 — Amount-range filters missing; search scans whole tables in Python
- **Evidence (code/runtime):** `/invoices?min_total=0&max_total=10` returns 200 with **no filtering**;
  `/search` accepts only `q, supplier, file_type, status`; `search/service.py` does
  `db.query(Document)…all()` and `db.query(DocumentChunk)…all()` then filters in Python.
- **Impact:** Task 5 explicitly requires amount-range filters and combined filtering; §13 requires
  DB-level pagination/filtering. At thousands of documents this loads the corpus per request.
- **Fix:** SQL-level filtering + joins for date/amount/supplier/type/status on both search modes,
  bounded candidate sets; add `min_total`/`max_total` to invoices.

### H5 — Document Management screen omits required Extraction and Validation status
- **Evidence (code):** `frontend/app/documents/page.tsx` headers are
  `Filename | Type | Uploaded | Status | Pages/Sheets | Invoices | Class`; `_doc_out` exposes no
  document-level validation/extraction status.
- **Impact:** Task 6C explicitly lists "Extraction status, Validation status" columns. Screen is
  connected to the API but incomplete against the spec.
- **Fix:** aggregate `validation_status` + `extraction_status` server-side, render both columns.

### H6 — Manual-correction audit trail records no-op rows and silently nulls bad input
- **Evidence (code):** UI `beginEdit` fills **all** 8 fields, `save` posts the entire `form`, and the
  backend writes a `ManualCorrection` per field unconditionally; `parse_money` returns `None` for
  unparseable input, so `total: "abc"` is stored as NULL with no error.
- **Impact:** correction history (an explicit audit requirement) is polluted with unchanged values;
  invalid edits destroy data silently instead of returning 422.
- **Fix:** client sends only changed fields; server skips no-ops, rejects invalid monetary input
  with 422, and normalizes dates.

---

## MEDIUM

| ID | Gap | Evidence | Impact |
|---|---|---|---|
| M1 | Job timeout only enforced for Celery | `job_timeout_seconds` referenced only in `workers/tasks.py` | Inline mode can run unbounded |
| M2 | `OCR_ENABLED` config is dead | only defined in `core/config.py:13` | Misleading config surface |
| M3 | No auth / rate limiting | no middleware or dependency in `main.py` | Acceptable for local demo; must be stated |
| M4 | Responses are ad-hoc dicts | route handlers return `dict`, no response models | Weak OpenAPI contract |
| M5 | N+1 in document list | `_doc_out` uses `len(d.invoices)` per row | Slower list at scale |
| M6 | Jobs screen has no status filter | `frontend/app/jobs/page.tsx` renders one unfiltered table | Task 6I expects queued/running/completed/failed views |
| M7 | Merged Excel cells not back-filled | `openpyxl` `read_only=True` yields `None` for non-anchor cells | "Handle merged cells" only partial |
| M8 | Upload shows no progress bar | `uploadFiles(files, onProgress)` never uses `onProgress` | Task 6B "Upload progress" unmet |
| M9 | No security headers | no middleware adding `X-Content-Type-Options` etc. | Hardening gap |
| M10 | E2E coverage thin | 2 Playwright specs for 9 screens | Validation/correction/filter flows untested |
| M11 | `processing_history` not exposed | no endpoint returns it | Audit not inspectable via API |
| M12 | PDF timeout granularity | page loop has no deadline check | Ties to M1 |

## LOW

| ID | Gap |
|---|---|
| L1 | `@app.on_event` deprecated (should be lifespan) |
| L2 | shadcn/ui CLI not used — hand-rolled Tailwind primitives (documented in ARCHITECTURE) |
| L3 | pgvector not used — embeddings stored as JSON and cosine-scored in Python (documented) |
| L4 | No dark theme (optional in spec) |
| L5 | `pandas` pinned in requirements but unused |
| L6 | No coverage tooling (`pytest-cov`) |
| L7 | Big-endian TIFF magic (`MM\0*`) handled in one branch only |

## Requirements assessed as met (spot-checked, not just claimed)
All required endpoints exist; job states queued→processing→completed/failed implemented; batch
partial success isolated per file; corrupt/empty/unsupported rejection verified; scanned PDF + image
OCR verified end-to-end; multi-sheet Excel/CSV verified; null-not-invented extraction verified;
Decimal validation verified; duplicate confirmed/probable verified; PDF↔Excel field diffs verified;
corrections persist with originals; keyword + semantic search work; frontend talks to the real API
(no mock data found); 27 backend + 2 browser tests pass; evaluation metrics are from real runs.

## Fix status for this pass (all applied + regression-tested)

Fixed in the QA commit, each with a test or runtime re-verification:
- **C1** — `_archive_and_reset_artifacts()` in `services/pipeline.py` snapshots prior invoices +
  corrections into `processing_history` (`artifacts_archived` event), then deletes prior
  pages/invoices/line items/validations/corrections/chunks/verification rows before reprocessing.
  Existing-invoice query now excludes the current document. Verified: retry leaves exactly 1
  invoice; archive inspectable via new `GET /documents/{id}/history`. Tests: 3 in `test_regressions.py`.
- **H1** — `compare_pair()` returns `no_comparable_data` when zero fields match and none are
  missing-on-one-side; `requires_manual_review=True`. Tests: empty pair, one-sided pair.
- **H2** — uploads now stream to disk in 1 MiB chunks (`core/security.py:save_upload_stream`),
  enforce `MAX_UPLOAD_MB` while writing, delete partial files, compute SHA-256 incrementally,
  validate extension/MIME before touching disk and magic bytes from a bounded head; batch capped at
  50 files (413). Tests: cap, partial-file cleanup, magic mismatch, batch cap.
- **H3** — delete handler removes dependent `CrossVerification` / `ValidationError` /
  `ProcessingHistory` rows before deleting the document, and SQLite connections enable
  `PRAGMA foreign_keys=ON`; pipeline reset also clears verification rows referencing replaced
  invoices. Test: delete removes verification rows + file.
- **H4** — `/invoices` and `/search` accept `min_total`/`max_total` (Decimal, 422 on garbage);
  `SemanticSearchIn` accepts supplier/doc_type/status/date/amount filters. Search filtering runs in
  SQL over `Invoice`/`Document` (bounded candidate sets: 500 keyword docs, 2000 chunks) — no more
  loading all documents/chunks then filtering in Python. Tests: amount filter, keyword+semantic search filters.
- **H5** — `_doc_out` aggregates `extraction_status` and `validation_status`; Documents table now
  shows Extraction and Validation columns. Test: statuses exposed on `/documents`.
- **H6** — correction handler validates money (`parse_money`) and date (`normalize_date`), returns
  422 on unparseable input leaving the invoice untouched, and skips no-op writes; frontend now
  sends only changed fields/line items and disables Save when nothing changed. Tests: input rejection
  and changed-only audit.
- **M1/M12** — `job_timeout_seconds` now enforced for inline/direct runs too: `run_document_job`
  computes a deadline, passes it to processors, and `pdf_processor` / `excel_processor` check it per
  page/sheet; `ProcessingTimeout` fails the job cleanly.
- **M2** — `OCR_ENABLED=false` is honoured by `ocr_available()` (test added).
- **M5** — `GET /documents` eager-loads invoices (`selectinload`) to remove the N+1.
- **M6** — Jobs screen has status-filter buttons with counts and auto-refresh.
- **M8** — upload uses XHR with a real upload progress bar (`role="progressbar"`).
- **M9** — responses carry `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
  `Referrer-Policy: no-referrer`, `Cache-Control: no-store`.
- **M11** — `GET /documents/{id}/history` exposes the processing audit trail.
- **L1** — startup moved to FastAPI `lifespan` (deprecation warning gone).
- **L5** — unused `pandas` removed from `requirements.txt`.
- **Extra found during fix verification** — Validation Center was one-shot (stale until manual
  reload); it now polls every 3 s so newly processed flagged invoices appear live.

### Remaining known limitations (accepted/documented, not silently dropped)
| ID | Limitation | Why accepted / next step |
|---|---|---|
| M3 | No authentication / per-IP rate limiting | Out of scope for local single-user demo; add API-key/OIDC + reverse-proxy rate limit before any shared deployment |
| M4 | Route handlers return ad-hoc dicts (no Pydantic response models) | OpenAPI schema less precise; response schemas are a safe follow-up refactor |
| M7 | Merged Excel cells: anchor value only, non-anchor cells stay blank | Horizontal header merges are common; `openpyxl` read-only mode doesn't expose merge ranges — full fix needs non-read-only mode (memory trade-off) |
| M10 | E2E covers 5 workflows, not every screen/filter | Unit/API tests cover filters/statuses; Playwright kept to high-value flows for runtime |
| L2 | shadcn/ui primitives are hand-rolled Tailwind components in `components/ui.tsx` | Documented in `docs/ARCHITECTURE.md`; CLI not run |
| L3 | No pgvector ANN index — embeddings stored as JSON and cosine-scored in Python over ≤2000 bounded chunks | Works on SQLite + Postgres; pgvector column + IVFFlat/HNSW index is the scale next step (documented) |
| L4 | Light theme only | Dark mode optional in spec |
| L6 | No coverage tooling (`pytest-cov`) | Not installed on host; test counts reported instead |
| L7 | Big-endian TIFF (`MM\0*`) accepted by `validate_magic`; Pillow handles both endiannesses in decoding | Edge case verified only by code inspection |

### Verification after fixes (measured, 2026-12-18)
- `python -m pytest backend/tests -q` → **44 passed** (27 existing + 17 new regression tests).
- `frontend: npm run build` → compiled successfully.
- `frontend: npx playwright test` against restarted backend (:8000, demo SQLite) + production
  frontend (:3000) → **5 passed** (was 2).
- Live API re-check: health OK on restarted backend; new `/documents/{id}/history` returns archive event.
