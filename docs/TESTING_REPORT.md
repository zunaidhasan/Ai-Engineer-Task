# Testing Report

## Backend (pytest) — measured
Command: `python -m pytest backend/tests -q`
Result on the submission host: **27 passed** (run 2026-12-18; re-run `python -m pytest backend/tests -q` to reproduce).

Coverage by file:
- `test_processors.py` (7): digital PDF, multi-page PDF, scanned-PDF OCR (RapidOCR on this host;
  Tesseract path present), image OCR, corrupt PDF graceful failure, multi-sheet Excel with row refs,
  semicolon CSV delimiter detection.
- `test_extraction_validation.py` (11): full-field rule-based extraction, null-not-invented semantics,
  date ambiguity (03/04/2025 → null), money parsing, total/subtotal/line arithmetic (Decimal),
  required + negative checks, duplicate confirmed/probable, cross-verification match/mismatch/missing.
- `test_api.py` (9): health; upload→process→invoice→validation flow incl. duplicate flagging;
  batch partial success with a corrupt file isolated; unsupported `.exe` and empty file → 422;
  manual correction preserving original value + history; keyword + semantic search;
  verification endpoint (PDF vs XLSX register); job retry attempt increment; dashboard stats.

Failure scenarios covered: corrupted PDF, empty file, unsupported extension, wrong magic bytes,
missing fields, wrong totals, duplicate upload, OCR-engine absence (processor unit path),
LLM-unavailable → rule-based fallback (provider code path; live LLM call NOT MEASURED — no key on host).

## Frontend (Playwright) — measured
Spec: `frontend/tests/workflow.spec.ts`. Run 2026-12-18 against the live apps
(backend :8000 + production frontend :3000): **2 passed** — (1) upload a PDF → documents list →
document detail shows extracted invoice → keyword search finds it; (2) dashboard renders backend stats.
Also verified: `npm run build` compiles all 12 routes; live curl checks confirmed backend health and
end-to-end scanned-PDF OCR (RapidOCR) extraction through the running API.

## Evaluation
See `docs/EVALUATION_REPORT.md` (measured by `scripts/evaluate.py` over the labeled synthetic dataset).

## Database migrations
`alembic upgrade head` + `downgrade base` verified against SQLite on this host (2026-12-18).
PostgreSQL migration run NOT MEASURED (no Docker on host) — compose file provided for reviewers.
