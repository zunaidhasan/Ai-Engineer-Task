# Testing Report

## Backend (pytest) — measured
Command: `python -m pytest backend/tests -q`
Result on the submission host: **44 passed** (run 2026-12-18 after the QA pass; re-run to reproduce).

Coverage by file:
- `test_processors.py` (7): digital PDF, multi-page PDF, scanned-PDF OCR (RapidOCR on this host;
  Tesseract preferred when binary present), image OCR, corrupt PDF graceful failure, multi-sheet
  Excel with row refs, semicolon CSV delimiter detection.
- `test_extraction_validation.py` (11): full-field rule-based extraction, null-not-invented semantics,
  date ambiguity (03/04/2025 → null), money parsing, total/subtotal/line arithmetic (Decimal),
  required + negative checks, duplicate confirmed/probable, cross-verification match/mismatch/missing.
- `test_api.py` (9): health; upload→process→invoice→validation flow incl. duplicate flagging;
  batch partial success with a corrupt file isolated; unsupported `.exe` and empty file → 422;
  manual correction preserving original value + history; keyword + semantic search;
  verification endpoint (PDF vs XLSX register); job retry attempt increment; dashboard stats.
- `test_regressions.py` (17, added by the QA pass — see `docs/FINAL_GAP_ANALYSIS.md`): retry is
  idempotent (invoices/pages/chunks replaced, not duplicated; archive event recorded); empty/sparse
  pairs yield `no_comparable_data`/`partial`; delete removes verification rows + file; amount-range
  filters on `/invoices` and `/search` (keyword + semantic) incl. 422 on bad numbers; document-level
  extraction/validation statuses; correction audit records changed fields only, rejects invalid
  money/date with 422; batch cap 413; oversized upload rejected with no partial file left; magic-byte
  mismatch; security headers; `/documents/{id}/history`; `OCR_ENABLED=false` toggle.

Failure scenarios covered: corrupted PDF, empty file, unsupported extension, wrong magic bytes,
oversized upload (cap enforced while streaming), batch too large, missing fields, wrong totals,
duplicate upload, OCR-engine absence (processor unit path), `OCR_ENABLED=false`, correction with
invalid input, all-empty cross-verification pair, LLM-unavailable → rule-based fallback (provider
code path; live LLM call NOT MEASURED — no key on host).

## Frontend (Playwright) — measured
Spec: `frontend/tests/workflow.spec.ts`. Run 2026-12-18 against the live apps
(backend :8000 + production frontend :3000, both restarted on the QA-fixed build): **5 passed**:
1. upload a PDF → documents list → document detail shows extracted invoice → keyword search finds it;
2. dashboard renders backend stats;
3. validation center live-polls and shows the newly processed flagged invoice;
4. manual correction saves only the changed field and history shows original (999.00) vs corrected;
5. job monitoring status filter (Failed) works.
Also verified: `npm run build` compiles all 12 routes; live curl checks confirmed backend health and
end-to-end scanned-PDF OCR (RapidOCR) extraction through the running API.

## Evaluation
See `docs/EVALUATION_REPORT.md` (measured by `scripts/evaluate.py` over the labeled synthetic dataset).

## Database migrations
`alembic upgrade head` + `downgrade base` verified against SQLite on this host (2026-12-18).
PostgreSQL migration run NOT MEASURED (no Docker on host) — compose file provided for reviewers.
