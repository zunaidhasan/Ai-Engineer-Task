# AI Disclosure

## AI-assisted development
This submission was developed with an AI coding assistant (OpenCode / Muse-class model)
acting as engineer: code generation, iterative debugging, test execution, and documentation drafting.
All code was executed and verified locally (clean-room dependency install, backend tests, frontend build,
Playwright E2E, SQLite+PostgreSQL migrations, Redis/Celery transport, evaluation run);
results reported are measured outputs of those runs, including failures that were found and fixed
(e.g., OCR line-ordering, money-regex currency codes, semantic-search import; final audit:
invalid/conflicting dependency pins, SQLite-incompatible `ALTER COLUMN`, missing index migration,
Mermaid/SVG escaping).

## AI in the product
- **Extraction provider abstraction** (`backend/app/extraction/provider.py`):
  - `LLM_PROVIDER=openai_compatible` — real LLM via any OpenAI-compatible HTTP API
    (`LLM_BASE_URL`, `LLM_MODEL`, `LLM_API_KEY` from environment; never hardcoded). JSON responses
    are validated against the Pydantic `ExtractedInvoice` schema, retried up to 3 times, and fall
    back to the rule-based extractor with a recorded warning on persistent failure.
  - `LLM_PROVIDER=rule_based` (default) — deterministic offline label/regex extraction over
    already-extracted document text. This is **not** an LLM call and is labelled `rule_based`
    in every stored record (`invoices.extraction_provider`).
- **Embeddings**: `EMBEDDING_PROVIDER=openai_compatible` (real API) or `hashing` — a local,
  deterministic TF-hashing embedding used offline and labelled `hashing_local`. Semantic search
  falls back to keyword ranking when no embeddings are indexed.
- **Prompt templates** (version-controlled): `backend/app/extraction/prompts/`
  - `invoice_extraction.md` — structured extraction; treats document text as untrusted data
    (prompt-injection defence), null-not-invented rule, confidence caveat.
  - `table_extraction.md`, `field_normalization.md`, `ambiguity_detection.md`,
    `document_classification.md`.
- **Confidence scores** are provider self-reports stored for triage only; UI/reporting copy states
  they are not calibrated probabilities. Validation (Task 3) is fully deterministic Decimal logic
  independent of any LLM.

## External dependencies at runtime
None required for the default offline configuration. Optional: any OpenAI-compatible LLM/embedding
endpoint configured by the operator. OCR uses local engines only (Tesseract or RapidOCR-ONNX).
No invoice content is sent anywhere unless the operator configures the LLM provider.
