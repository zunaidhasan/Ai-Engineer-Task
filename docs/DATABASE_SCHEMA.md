# Database Schema

SQLAlchemy models (`backend/app/models/models.py`) define **10 application tables**. The same models
and migrations run on **SQLite** (local/tests) and **PostgreSQL 16** (Docker Compose image
`pgvector/pgvector:pg16`). Enums use `native_enum=False`, so both engines store them as `VARCHAR`.

Migrations (`backend/alembic/versions/`):
- `0001_initial_schema` — creates the 10 tables and the initial indexes.
- `0002_validation_error_text` — widens `validation_errors.expected/actual` to `TEXT`; uses Alembic
  batch mode so it works on SQLite and PostgreSQL. PostgreSQL enforces `VARCHAR(256)` while SQLite
  does not, and duplicate-match evidence can exceed 256 characters.
- `0003_model_indexes` — aligns indexes with the SQLAlchemy models (foreign-key lookup indexes,
  invoice number/supplier indexes, and the composite job status/created-at index).

## ER diagram (Mermaid)

```mermaid
erDiagram
    DOCUMENTS ||--o{ DOCUMENT_PAGES : pages
    DOCUMENTS |o--o{ PROCESSING_JOBS : jobs
    DOCUMENTS ||--o{ INVOICES : extracts
    DOCUMENTS |o--o{ VALIDATION_ERRORS : has
    DOCUMENTS |o--o{ CROSS_VERIFICATIONS : document_a
    DOCUMENTS |o--o{ CROSS_VERIFICATIONS : document_b
    DOCUMENTS ||--o{ DOCUMENT_CHUNKS : chunks
    DOCUMENTS ||--o{ PROCESSING_HISTORY : history
    INVOICES ||--o{ INVOICE_LINE_ITEMS : has
    INVOICES ||--o{ VALIDATION_ERRORS : flags
    INVOICES ||--o{ MANUAL_CORRECTIONS : corrected_by
    INVOICES |o--o{ CROSS_VERIFICATIONS : invoice_a
    INVOICES |o--o{ CROSS_VERIFICATIONS : invoice_b

    DOCUMENTS {
        string id PK
        string original_filename
        string stored_filename
        string file_type "pdf|image|excel|csv"
        string file_extension
        string mime_type
        int file_size
        string sha256 "indexed"
        enum status "queued|processing|completed|failed|partial; indexed"
        int page_count
        int sheet_count
        text extracted_text
        json processing_metadata
        json warnings
        text error_message
        string document_class
        datetime created_at
        datetime updated_at
    }
    DOCUMENT_PAGES {
        string id PK
        string document_id FK
        string kind "page|sheet|image|rows"
        int page_number
        string sheet_name
        text text
        json tables
        json rows
        string extraction_method "digital|ocr_tesseract|ocr_rapidocr|spreadsheet|csv"
        json metadata_json
        datetime created_at
    }
    PROCESSING_JOBS {
        string id PK
        string document_id FK "nullable; indexed"
        enum job_type "document_processing|validation|verification"
        enum status "queued|processing|completed|failed; indexed"
        int attempt
        text error_message
        float duration_seconds
        datetime started_at
        datetime finished_at
        datetime created_at
        datetime updated_at
    }
    INVOICES {
        string id PK
        string document_id FK "indexed"
        string invoice_number "indexed"
        string invoice_number_normalized "indexed"
        string invoice_date
        string supplier_name "indexed"
        string customer_name
        decimal subtotal "NUMERIC(18,2)"
        decimal tax "NUMERIC(18,2)"
        decimal total "NUMERIC(18,2)"
        string currency
        json confidence
        json source_references
        json raw_values
        json missing_fields
        boolean requires_manual_review
        string validation_status "pending|valid|warning|invalid"
        string duplicate_status "none|probable|confirmed"
        string cross_verification_status
        string extraction_provider
        datetime created_at
        datetime updated_at
    }
    INVOICE_LINE_ITEMS {
        string id PK
        string invoice_id FK "indexed"
        string description
        decimal quantity "NUMERIC(18,4)"
        decimal unit_price "NUMERIC(18,4)"
        decimal tax "NUMERIC(18,2)"
        decimal amount "NUMERIC(18,2)"
        json source_reference
    }
    VALIDATION_ERRORS {
        string id PK
        string invoice_id FK "indexed"
        string document_id FK "nullable; indexed"
        string rule
        string field
        string severity "error|warning"
        text message
        text expected "TEXT since 0002"
        text actual "TEXT since 0002"
        datetime created_at
    }
    CROSS_VERIFICATIONS {
        string id PK
        string document_a_id FK "nullable; indexed"
        string invoice_a_id FK "nullable"
        string document_b_id FK "nullable; indexed"
        string invoice_b_id FK "nullable"
        text match_basis
        float match_score
        string verification_status "match|partial|mismatch|ambiguous|missing_record|no_candidate|no_comparable_data"
        json field_comparisons
        boolean requires_manual_review
        datetime created_at
    }
    MANUAL_CORRECTIONS {
        string id PK
        string invoice_id FK "indexed"
        string field
        string line_item_id "logical line-item id; no FK"
        json original_value
        json corrected_value
        string corrected_by
        text note
        datetime created_at
    }
    PROCESSING_HISTORY {
        string id PK
        string document_id FK "indexed"
        string job_id "logical job id; no FK"
        string event
        json detail
        datetime created_at
    }
    DOCUMENT_CHUNKS {
        string id PK
        string document_id FK "indexed"
        int chunk_index
        json source_reference
        text text
        json embedding "JSON float array; cosine-scored in Python"
        string embedding_provider
        datetime created_at
    }
```

## Notes
- **Money and quantities** use SQLAlchemy `Numeric`: money `NUMERIC(18,2)`, quantity/unit price
  `NUMERIC(18,4)`; Python code uses `Decimal` end to end.
- **Indexes (18)** are declared on the models and created by migrations `0001` + `0003`:
  - `documents(sha256)`, `documents(status)`
  - `document_pages(document_id)`, `processing_jobs(document_id)`, `processing_jobs(status)`,
    `processing_jobs(status, created_at)`, `processing_history(document_id)`, `document_chunks(document_id)`
  - `invoices(document_id)`, `invoices(invoice_number)`, `invoices(invoice_number_normalized)`,
    `invoices(supplier_name)`
  - `invoice_line_items(invoice_id)`, `manual_corrections(invoice_id)`
  - `validation_errors(invoice_id)`, `validation_errors(document_id)`
  - `cross_verifications(document_a_id)`, `cross_verifications(document_b_id)`
- `manual_corrections.line_item_id` and `processing_history.job_id` are stored identifiers without a
  foreign-key constraint; all other `*_id` columns above are foreign keys to the named tables.
- **Embeddings** are JSON float arrays in `document_chunks.embedding` in both engines today; search
  isolates cosine scoring in `app/search/service.py`. The Compose database uses the
  `pgvector/pgvector:pg16` image so a future migration can switch the column to native `vector` + ANN
  index without changing deployment infrastructure. No pgvector extension or `vector` column is used
  by the current schema.
- **Migration verification** (measured 2026-12-18 in the final submission audit):
  - SQLite: `python -m alembic upgrade head` → `alembic check` ("No new upgrade operations detected")
    → `alembic downgrade base` → `upgrade head`; all exit 0. After upgrade: 18 indexes and
    `validation_errors.expected/actual` have type `TEXT`.
  - PostgreSQL 16.4: the same four commands on a fresh database all exit 0; `expected/actual` are
    `text` and 18 model indexes exist (plus primary-key/unique constraint indexes).
  - PostgreSQL runtime smoke after migration: `uvicorn` against the freshly migrated database returned
    health ok and completed `invoice_001_digital.pdf` as INV-2025-001 (total 1100.00, validation valid).
  - Covered by `backend/tests/test_regressions.py::test_alembic_migration_roundtrip_sqlite`.
