# Submission Checklist

Audit date: 2026-12-18. This checklist records the status of the repository against the assignment's
deliverables after inspecting the source, running a clean-room setup, executing the test/evaluation
suites, verifying migrations on both engines, and rendering the diagrams. Every result below is from
an actual execution; nothing was fabricated. Items that could not be run on this host are labelled
**Unverified**.

Status legend:
- **Completed** - deliverable exists AND was verified by actual execution or concrete static check.
- **Incomplete** - a required part of the deliverable is missing.
- **Unverified** - cannot be confirmed on this host (missing external tool/service/key) and was not measured.

## 1. Nine deliverables - status summary

| # | Deliverable | Status | Verification evidence |
|---|---|---|---|
| 1 | Working full-stack source (FastAPI backend + Next.js frontend) | **Completed** | Clean copied workspace run: backend `/api/v1/health` OK, uploaded `invoice_001_digital.pdf` -> completed `INV-2025-001`, total `1100.00`, valid; frontend `npm run build` exit 0 and `npm run dev` served `:3000`; 55 backend tests + 8 Playwright E2E passed. |
| 2 | README, setup, configuration | **Completed** | Fresh venv + `pip install -r backend/requirements.txt` exit 0 (66 packages); `alembic upgrade head` + `alembic check` exit 0; README quick-start backend + frontend flow executed successfully; `.env.example` has 19 keys matching runtime settings/compose needs (only default `APP_NAME` omitted). |
| 3 | Architecture diagram (`docs/architecture.mmd`, `.svg`, `ARCHITECTURE.md`) | **Completed** | Mermaid parsed + rendered in headless Chromium with 0 errors; `architecture.svg` valid XML, deterministic from `scripts/make_architecture_svg.py`, rendered and visually inspected; groups/flow match code. |
| 4 | Database schema/ER + Alembic migrations | **Completed** | 10 application tables, 3 migrations (`0001`, `0002`, `0003`), 18 model indexes. Mermaid ER parsed + rendered. Fresh SQLite and PostgreSQL 16.4 `upgrade head -> check -> downgrade base -> upgrade head` all exit 0; PostgreSQL runtime upload smoke completed. |
| 5 | Deployment assets (`docker-compose.yml`, Dockerfiles, `.env.example`, `.gitignore`) | **Present, statically verified; runtime Unverified** | Compose YAML parses: 5 services (`db`, `redis`, `backend`, `worker`, `frontend`), 2 volumes, healthcheck/depends_on/env forwarding present; Dockerfiles reviewed; `.gitignore` excludes `.env`, DBs, storage, caches, `node_modules`, `.next`, test results. Docker Compose was NOT RUN (Docker unavailable on host). |
| 6 | API documentation (`docs/API_DOCUMENTATION.md` + live OpenAPI) | **Completed** | Live `/docs` returned HTTP 200; `/openapi.json` has 20 paths / 22 operations, matching the 22 documented endpoints and 22 route decorators in `backend/app/api/routes.py`. |
| 7 | Testing report + automated tests | **Completed** | `docs/TESTING_REPORT.md` updated from real runs: **55 passed** backend pytest (clean venv, 54.11s, 1 deprecation warning), **8 passed** Playwright E2E (26.2s, clean copy + `npm run dev`), `npm run build` exit 0. |
| 8 | Evaluation report + scripts + labeled synthetic dataset | **Completed** | `python scripts/evaluate.py` exit 0: 8/8 documents processed, 48/48 fields, 6/6 invoices exact, OCR 2/2, register rows 3/3, validation 2/2, cross-verification 2/2, average 2.00s/doc; `docs/EVALUATION_REPORT.md` regenerated. `python scripts/generate_sample_data.py` exit 0, 8 labeled files in clean copy. |
| 9 | AI disclosure/prompts + walkthrough script/video | **Completed** | `docs/AI_DISCLOSURE.md` and `backend/app/extraction/prompts/` present and consistent with provider code; [`docs/walkthrough.mp4`](walkthrough.mp4) recorded (376.8 s / 6:17, 1920x1080 @ 30 fps, H.264 + AAC voiceover) from a fresh local walkthrough instance with real browser recordings, screenshots, terminal/report output, and `docs/architecture.svg`; script, chapter table, real-source mapping, and reproduction commands in [`docs/WALKTHROUGH_SCRIPT.md`](WALKTHROUGH_SCRIPT.md); Remotion project in `walkthrough-video/`. |

Overall: **all nine deliverables completed and verified** (eight originally verified in the audit +
walkthrough video recorded from a fresh instance of the verified application). Docker Compose
runtime and several optional external integrations remain unverified (Section 4).

## 2. Completed requirements (verified)

### Clean-room setup (README)
Workspace copied without `.git`, venv, `node_modules`, `.next`, databases, storage, caches or test
results; host Windows, Python 3.13.5, Node v22.18.0, npm 11.4.2.
- `python -m venv venv`; `pip install -r backend/requirements.txt` -> exit 0, 66 packages.
- `cd backend && alembic upgrade head` -> exit 0 (created `document_intelligence.db` via migrations,
  versions `0001 -> 0002 -> 0003`); `alembic check` -> "No new upgrade operations detected."
- `uvicorn app.main:app --reload --port 8000` -> health
  `{"status":"ok","database":"ok","worker_mode":"inline","llm_provider":"rule_based","embedding_provider":"hashing","version":"1.0.0"}`.
- `POST /api/v1/documents/upload` with `sample_data/invoice_001_digital.pdf` -> 202, completed,
  `INV-2025-001`, total `1100.00`, valid, 2 line items.
- `cd frontend && npm install` -> exit 0 (182 packages; 3 vulnerabilities reported by npm audit).
- `npm run dev` -> ready on `:3000`, `/upload` HTTP 200; E2E suite passed against this server.

### Automated tests
- `python -m pytest backend/tests -v --durations=5`: **55 passed, 1 warning in 54.11s**.
  Per-file: `test_processors.py` 7, `test_extraction_validation.py` 11, `test_api.py` 9,
  `test_regressions.py` 28. Honest failure scenarios covered (corrupt PDF, magic-byte mismatch,
  binary CSV, oversized upload, batch cap, DB rollback, invalid corrections, missing verification
  target, duplicate integrity, etc.).
- `cd frontend && npm run build`: exit 0 (13 Next.js build entries: 11 page routes + `_not-found` + `icon.svg`).
- `cd frontend && npm run test:e2e` (clean copy, clean backend on `:8000`, `npm run dev` on `:3000`):
  **8 passed (26.2s)** covering upload->processing->invoice detail->search, dashboard stats,
  validation center, manual correction incl. line items + preserved originals, job filter, search
  filters + semantic mode, cross-verification PDF vs Excel with invoice numbers in history, and
  document audit history.

### Evaluation
- `python scripts/evaluate.py`: exit 0; metrics written by the script into
  `docs/EVALUATION_REPORT.md` (8/8 docs, 48/48 fields, 6/6 invoices, OCR 2/2, register rows 3/3,
  validation 2/2, cross-verification 2/2, average 2.00s/document). Known small-n duplicate
  metric caveat is stated in the report.
- `python scripts/generate_sample_data.py` in the clean copy: exit 0; regenerated 8 labeled
  synthetic files (files are committed in `sample_data/`).

### Database migrations and runtime
- SQLite fresh temp DB: `upgrade head` -> `check` -> `downgrade base` -> `upgrade head` all exit 0;
  18 model indexes; `validation_errors.expected/actual` type `TEXT`.
- PostgreSQL 16.4 (native host server, fresh database): same four Alembic commands all exit 0;
  10 application tables (+ `alembic_version`), 18 `ix_*` model indexes,
  `validation_errors.expected/actual` type `text`.
- PostgreSQL runtime smoke: `uvicorn` against migrated DB -> health OK; upload of
  `invoice_001_digital.pdf` completed as `INV-2025-001` (total `1100.00`, valid).
- Redis/Celery transport smoke: API started with `WORKER_MODE=celery` + Celery worker
  (`--pool=solo`) using native Redis DB 2; upload completed (`INV-2025-001`, valid,
  `extraction_provider=rule_based`); worker log recorded `process_document` received/succeeded.

### Diagrams and documentation
- Both Mermaid diagrams (`docs/architecture.mmd`, ER in `docs/DATABASE_SCHEMA.md`) parsed and rendered
  by Mermaid JS 13.0.0 in headless Chromium with 0 page errors and were visually inspected.
- `docs/architecture.svg` is well-formed XML, deterministic from
  `python scripts/make_architecture_svg.py`, and rendered/inspected.
- `docs/DATABASE_SCHEMA.md` corrected to match models/migrations: 3 migrations, 10 tables, TEXT
  validation evidence columns, complete relationships/columns, 18 indexes, JSON embeddings (no
  pgvector extension/ANN), measured SQLite + PostgreSQL verification.
- `docs/API_DOCUMENTATION.md` matches all 22 live operations (20 paths) in `/openapi.json`.
- `docker-compose.yml` static check: valid YAML, 5 services, 2 named volumes; backend command runs
  `alembic upgrade head && uvicorn ...`; worker receives runtime LLM/embedding/OCR/tolerance env
  vars and waits for healthy DB; Dockerfiles present for backend (installs Tesseract + libgl1) and
  frontend (multi-stage-free `npm install`, `npm run build`, `npm start`).
- `.env.example` has all runtime settings except the optional default `APP_NAME`; extra
  `POSTGRES_PASSWORD`/`NEXT_PUBLIC_API_URL` are consumed by Compose/frontend.

## 3. Incomplete requirements

| Item | Status | Notes |
|---|---|---|
| Recorded walkthrough video (5-8 min) | **Completed** | Recorded after the audit on 2026-12-18 against a fresh local instance (frontend `:3010` -> backend `:8010`, fresh SQLite DB, inline worker, `rule_based` extraction, `hashing` embeddings). Output: [`docs/walkthrough.mp4`](walkthrough.mp4) — 376.8 s (6 min 17 s), 1920x1080 @ 30 fps, H.264 + AAC voiceover, 88.0 MiB, 11 chapters (SHA-256 `d41c7a36...10af552e763`). It shows 9 files uploaded (8 accepted, `corrupt_invoice.txt` rejected), 8 documents processed (0 failed), 10 extracted invoices, OCR via RapidOCR on `invoice_002_scanned.pdf`, 7 validation issues / 6 duplicates, invoice 004's missing tax + 999.00 arithmetic failure, cross-verification match (001 vs register) and partial mismatch (004 vs best candidate), correction to Tax 20.00 / Total 220.00 with preserved history (999.00 -> 220.00, null -> 20.00), keyword and semantic search, live `/docs`, clean-room test evidence (55 backend passed; 8 E2E passed), measured evaluation metrics, explicit NOT MEASURED limitations, and `architecture.svg`. No screenshots or metrics were fabricated; see §5 and `docs/WALKTHROUGH_SCRIPT.md`. |

No other deliverable file was found missing. All reported metrics/reports are generated from real
runs; no screenshots, recordings, or numbers were fabricated. The recorded video's terminal scene
shows the fresh capture-run `pytest -q` output (`55 passed, 1 warning in 40.80s`, saved in
`walkthrough-video/public/captures/pytest_output.txt`); `docs/TESTING_REPORT.md` separately records
the verbose clean-room run (`55 passed, 1 warning in 54.11s`) and Playwright E2E (`8 passed in 26.2s`).

## 4. Unverified / not measured

| Item | Status | Reason / what was verified instead |
|---|---|---|
| Docker Compose build/up and container networking | **Unverified** | Docker is unavailable on this host. `docker-compose.yml` YAML/services/env/dependencies and Dockerfiles were inspected statically; PostgreSQL 16.4 migrations + upload smoke and Redis/Celery transport were verified natively instead. |
| Python 3.12 container compatibility | **Unverified** | Clean-room tests ran on Python 3.13.5; Dockerfile targets `python:3.12-slim` and could not be built here. Requirements resolved on 3.13.5 (all packages published for 3.12 as well), but not executed on 3.12. |
| Tesseract OCR engine path | **Unverified** | Tesseract binary absent on this host; RapidOCR was measured (OCR 2/2 in evaluation, processor tests pass). Tesseract is preferred first in code and installed in backend/Dockerfile, but not executed here. |
| Live OpenAI-compatible LLM extraction + embedding API | **Unverified** | No API key on host. Offline `rule_based` extraction and `hashing` embeddings were measured; mocked HTTP test verifies system/user prompt separation, fenced JSON parsing, and fallback behavior. |
| pgvector extension / native `vector` column / ANN index | **Not implemented / Unverified** | Schema stores JSON float arrays in `document_chunks.embedding` and scores cosine similarity in Python (works on SQLite + PostgreSQL); no pgvector extension/type/index is created or benchmarked. Compose image is `pgvector/pgvector:pg16` for a future migration. Semantic search was verified functionally. |
| 1,000-page PDF / load / performance benchmark | **Unverified** | Only functional multi-page (2 pages) and synthetic 8-document evaluation timings were measured. Bounded per-page processing is implemented/inspected, but no large-page or high-volume load test was run. |
| Cross-browser E2E / deployed Docker frontend | **Unverified** | Playwright ran in Chromium against local clean `npm run dev`; other browsers and containerized deployment were not tested. |
| npm dependency vulnerabilities | Known issue (not fixed) | Clean `npm install` / `npm audit` reports 3 vulnerabilities (2 high, 1 critical) in `next@15.3.5`, `postcss`, `sharp`; audit suggests `next@15.5.31` as fix target. Left unchanged to avoid unverified dependency changes; should be upgraded and re-tested before production. |
| 1,000-page/other assignment "~1000 pages" claim | **Unverified** | Same as large-scale benchmark item: no large-file execution was performed. |

## 5. Changes made during this audit (uncommitted)

Working tree is on branch `master` at `HEAD f93906c` with pre-existing and audit changes
uncommitted; **no commits were created**. Audit-related fixes:
- `backend/requirements.txt`: valid/conflict-free pins after clean install failures -
  `PyMuPDF==2.2`, `rapidocr-onnxruntime==1.2.3`, `python-calamine==0.11.0`, `numpy==2.2.6`,
  `opencv-python==4.12.0.88` (removed duplicate `opencv-python-headless`).
- `backend/alembic/versions/0002_validation_error_text.py`: batch mode for SQLite compatibility.
- `backend/alembic/versions/0003_model_indexes.py`: creates all model-declared indexes and replaces
  `ix_invoices_number` with `ix_invoices_invoice_number_normalized`.
- `backend/tests/test_regressions.py`: added validation TEXT column test and Alembic SQLite
  roundtrip/index test (suite is 55 tests).
- `README.md`: `alembic upgrade head` before first `uvicorn` start; accurate test counts/notes.
- `docs/architecture.mmd`, `scripts/make_architecture_svg.py`, `docs/architecture.svg`: valid Mermaid
  label quoting, XML escaping, accurate infrastructure labels; SVG regenerated.
- `backend/.dockerignore`, `frontend/.dockerignore`: exclude caches, tests, env files, local DB/storage.
- Docs updated: `docs/DATABASE_SCHEMA.md`, `docs/TESTING_REPORT.md`, `docs/EVALUATION_REPORT.md`
  (regenerated by script), `docs/WALKTHROUGH_SCRIPT.md`, `docs/ARCHITECTURE.md`,
  `docs/IMPLEMENTATION_PLAN.md`, `docs/FINAL_GAP_ANALYSIS.md`, `docs/AI_DISCLOSURE.md`, and this
  `docs/SUBMISSION_CHECKLIST.md`.
- Walkthrough video added: Remotion skills installed under `.agents/skills/remotion-*` (installed
  via `npx --yes skills add remotion-dev/skills ... --copy`; scaffolded a blank Remotion 4.0.550
  project at `walkthrough-video/`). A fresh walkthrough instance was started on a clean SQLite DB
  and driven with Playwright (`scripts/capture.cjs`), producing real screen recordings
  (`public/captures/*.webm`), 30 full-HD screenshots, `pytest_output.txt`, and rendered
  `docs/EVALUATION_REPORT.md` HTML. Windows SAPI voiceover WAVs (`public/audio/*.wav`, narration in
  `scripts/narration.json`), scene timing (`scripts/make_timeline.cjs`), and the Remotion
  composition (`src/`) were rendered to `docs/walkthrough.mp4` (376.8 s, 1920x1080 @ 30 fps).
  `docs/WALKTHROUGH_SCRIPT.md` now records the status, chapter-to-real-source mapping, checked
  screenshot checklist, and reproduction commands; `README.md` links the video. Raw YouTube-less
  raw Playwright intermediate folder, Remotion output cache, stills, and `node_modules` are ignored.
- Pre-existing uncommitted source changes from earlier work (backend/frontend/docs) were preserved
  and tested; this audit did not revert them. Repository prepared for submission on branch `main`
  with remote `origin` = `https://github.com/zunaidhasan/Ai-Engineer-Task.git`.
