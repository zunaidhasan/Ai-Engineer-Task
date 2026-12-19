# Architecture

See `docs/architecture.mmd` (source) and `docs/architecture.svg` (rendered).

## Overview
Monorepo: Next.js frontend -> FastAPI backend -> document processors -> AI extraction ->
deterministic validation -> PostgreSQL. One pipeline function (`run_document_job`) is shared by
both transports: Celery+Redis in Docker, FastAPI BackgroundTasks locally (`WORKER_MODE`).

## Key design decisions
- **Bounded-memory PDF**: PyMuPDF page iterator; only one page rendered at a time for OCR;
  per-page failures recorded, other pages continue. Intended to suit large (for example ~1,000-page)
  PDFs without loading them whole; no 1,000-page load benchmark has been run on this host.
- **OCR engines**: Tesseract (pytesseract) preferred; RapidOCR-ONNX fallback when no Tesseract
  binary exists (the eval host). Engine used is recorded per page (`ocr_tesseract`/`ocr_rapidocr`).
  No engine -> warning + empty page, never fabricated text.
- **LLM abstraction**: `openai_compatible` (real API, Pydantic-validated JSON, 3 attempts,
  fallback to rule-based with warning) or `rule_based` (default offline deterministic parser,
  labelled `rule_based` everywhere). Document text is untrusted data (prompt-injection defence).
  Only the offline provider and mocked HTTP behavior were measured on this host (no API key).
- **Money**: `Decimal` end to end, configurable tolerance (default 0.01). No floats in comparisons.
- **Cross-verification**: explainable scoring (invoice number +0.5, supplier +0.25, date +0.15,
  total +0.10); ties/low scores -> `ambiguous`/`uncertain`/`missing_record`, flagged for review.
- **DB portability**: SQLAlchemy models and the three Alembic migrations (`0001` schema, `0002`
  batch-widened TEXT validation evidence, `0003` model indexes) run on SQLite (local/tests) and
  PostgreSQL 16 (Docker image `pgvector/pgvector:pg16`, waiting for a future vector-column
  evolution; embeddings are stored as JSON vectors and cosine-compared in the search service so
  both engines work today; no pgvector type/ANN index is used yet).
- **Frontend**: 11 routes/screens (dashboard, upload, documents list/detail, invoices list/detail,
  validation, verification, manual review, search, jobs), TanStack Query against the real API only -
  no static mock data anywhere. shadcn-style components are hand-rolled Tailwind primitives in
  `frontend/components/ui.tsx` (the shadcn CLI was not run; component API mirrors its
  Button/Card/Badge conventions).

## Request flow (upload)
1. `POST /documents/upload|batch` - magic-byte/MIME/size validation, safe stored name, SHA-256.
2. Document + Job rows created (`queued`), dispatch to Celery or inline BackgroundTasks.
3. Processor -> unified representation (pages/sheets/rows with source refs).
4. Extraction (per-document invoice, or per-row for registers) -> Invoices + LineItems.
5. Deterministic validation + duplicate detection -> ValidationErrors, review flags.
6. Chunks + embeddings persisted; status polling via `/documents/{id}/status`, jobs via `/jobs`.

## Diagram verification (measured 2026-12-18)
- `docs/architecture.mmd`: parsed and rendered with Mermaid JS in headless Chromium, 0 errors.
- `docs/architecture.svg`: valid XML, rendered and visually inspected; regenerated
  deterministically by `python scripts/make_architecture_svg.py` (mirrors the Mermaid diagram's
  frontend, backend/processors, validation, AI extraction, and data/infrastructure groups).
- Database ER diagram in `docs/DATABASE_SCHEMA.md`: parsed and rendered with Mermaid JS, 0 errors;
  columns, foreign keys, and 18 indexes checked against SQLAlchemy metadata and Alembic on both
  SQLite and PostgreSQL 16.4.
- Transport note: inline BackgroundTasks path and Celery+Redis path were both executed locally;
  native PostgreSQL 16.4 migrations and a runtime upload smoke were executed; Docker Compose
  container orchestration itself was not run on this host.
