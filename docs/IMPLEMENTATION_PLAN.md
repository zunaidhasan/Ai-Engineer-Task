# Implementation Plan — AI-Powered Document Intelligence System

## 1. Existing repository assessment
- Repository was **empty** (no framework, dependencies, or code) at `D:\Projects\Ai Engineer Task`.
- Host: Windows, Python 3.13.5, Node 22.18, npm 11.4, Git 2.53.
- Not available on host: Docker, Tesseract binary. Consequences (documented, not hidden):
  - Local run uses **SQLite** (`DATABASE_URL` env switches to PostgreSQL) and an
    **inline background worker** (`WORKER_MODE=inline`); Docker Compose provides
    PostgreSQL+pgvector, Redis, Celery worker, backend, frontend for the full deployment.
  - OCR uses **pytesseract when Tesseract is present**, else **RapidOCR (ONNX)** if installed,
    else records an explicit OCR-unavailable warning. OCR text is never hardcoded.

## 2. Assignment requirements checklist
| # | Requirement | Phase | Status |
|---|---|---|---|
| T1 | PDF (digital+scanned, multi-page, ~1000p streaming, tables, corrupt handling) | 2 | Implemented |
| T1 | Images JPG/JPEG/PNG/TIFF + preprocessing + OCR | 2 | Implemented |
| T1 | XLSX/XLS multi-sheet, merged/blank handling, sheet+row refs | 2 | Implemented |
| T1 | CSV delimiter/encoding detection, headers, row refs | 2 | Implemented |
| T1 | Unified output, validation, size/MIME, safe storage, batch isolation | 2 | Implemented |
| T2 | Invoice extraction schema (all fields, null-not-invented, Decimal) | 3 | Implemented |
| T2 | Prompts (invoice/table/normalize/ambiguity/classify), provider abstraction, retry | 3 | Implemented |
| T3 | Required-field, arithmetic (Decimal+tolerance), duplicates, manual-review flags | 4 | Implemented |
| T3 | Cross-verification PDF↔PDF & PDF↔Excel, field-level diffs, ambiguous flagged | 4 | Implemented |
| T4 | All REST endpoints, pagination/filtering, job states, retry, corrections+audit | 5 | Implemented |
| T5 | Normalized models (10 tables), keyword search, semantic embeddings+fallback | 5 | Implemented |
| T6 | Dashboard/upload/documents/invoices/validation/verification/review/search/jobs | 6 | Implemented |
| T7 | Unit+integration tests, failure scenarios, labeled synthetic eval + measured report | 7 | Implemented (measured) |
| §12 | Security: MIME/size/path-traversal, safe names, CORS, env secrets, no exec of uploads, prompt-injection note | 1–5 | Implemented |
| §13 | Bounded-memory PDF paging, async jobs, indexes, pagination, retries, timeouts | 2,5 | Implemented |
| §14 | README, architecture.mmd (+SVG), DB schema+ER+migrations, API docs, TESTING/EVALUATION/AI_DISCLOSURE/WALKTHROUGH | 8 | Implemented |

## 3. Proposed architecture
Monorepo: `frontend/` (Next.js App Router, TS, Tailwind, TanStack Query, Recharts, Lucide) +
`backend/` (FastAPI, SQLAlchemy, Pydantic, Alembic) + processors/extraction/validation/search/workers.
See `docs/architecture.mmd`. Key decisions:
- **Extraction providers**: `LLM_PROVIDER=rule_based` (default, deterministic, offline — parses
  extracted text with label/regex heuristics, clearly labelled as not an LLM call) or
  `openai_compatible` (real LLM via `LLM_BASE_URL`/`LLM_API_KEY`, JSON-mode, Pydantic-validated,
  retry×2, falls back to rule_based on failure with warning). Embeddings similarly:
  `EMBEDDING_PROVIDER=hashing` (local TF hashing, offline) or `openai_compatible`;
  semantic search falls back to keyword ranking when no embedding provider yields vectors.
- **Jobs**: Celery+Redis when `WORKER_MODE=celery`; default `inline` uses FastAPI
  `BackgroundTasks` calling the *same* `run_document_job()` function Celery wraps — one pipeline, two transports.
- **DB portability**: SQLAlchemy models run on SQLite (local/demo/tests) and PostgreSQL (Docker).
  Embeddings stored as JSON vectors in `document_chunks.embedding` (pgvector column optional in
  Docker via migration note); full-text via Postgres `tsvector` is documented, keyword search
  implemented portably with ILIKE + ranking so it works on both engines.
- Money: `Decimal` everywhere, configurable `MONEY_TOLERANCE` (default 0.01).

## 4. Development phases
1 Foundation (plan, config, Docker, DB, workers) → 2 Processors → 3 Extraction → 4 Validation/
verification → 5 API+search → 6 Frontend → 7 QA (tests + evaluation) → 8 Submission docs.

## 5. Testing strategy
pytest unit (processors, extraction, Decimal validation, duplicates, verification, chunks),
integration (TestClient: upload→process→invoice→validate→correct→search→retry, corrupt/empty/
unsupported failures), deterministic providers only (no paid LLM). Evaluation: labeled synthetic
dataset in `sample_data/` + `scripts/generate_sample_data.py` + `scripts/evaluate.py` producing
real measured metrics in `docs/EVALUATION_REPORT.md`. Frontend verified by production build +
Playwright spec (`frontend/tests/workflow.spec.ts`); browser run reported honestly.

## 5b. Post-QA independent audit
See `docs/FINAL_GAP_ANALYSIS.md` (reviewer methodology, severity, evidence). Status:
- **Fixed + regression-tested:** C1 (retry idempotency), H1 (no false match on empty pair),
  H2 (streaming bounded upload + batch cap), H3 (delete cleans dependents + FK pragma),
  H4 (SQL-level amount/date/supplier filters on invoices + search), H5 (Document screen Extraction/
  Validation columns), H6 (correction validation + no-op-free audit), plus M1/M2/M5/M6/M8/M9/M11,
  L1/L5 and live-polling Validation Center.
- **Known limitations (documented in FINAL_GAP_ANALYSIS.md):** M3 no auth/rate limiting, M4 no
  response models, M7 merged-cell back-fill, M10 e2e breadth, L2/L3/L4/L6/L7.
- **Measured after fixes:** pytest **44 passed**; Playwright **5 passed** (restarted production
  build); `npm run build` ✓; live API health ✓.

## 6. Deliverables checklist
README ✓ · docs/architecture.mmd + architecture.svg ✓ · docs/DATABASE_SCHEMA.md + Alembic
migration ✓ · docker-compose.yml ✓ · docs/API_DOCUMENTATION.md ✓ · docs/TESTING_REPORT.md ✓ ·
docs/EVALUATION_REPORT.md (measured) ✓ · docs/FINAL_GAP_ANALYSIS.md ✓ · docs/AI_DISCLOSURE.md +
extraction/prompts/ ✓ · docs/WALKTHROUGH_SCRIPT.md (script; video NOT recorded — manual step) ✓ ·
.env.example ✓ · .gitignore ✓
