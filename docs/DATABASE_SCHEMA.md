# Database Schema

PostgreSQL (Docker, pgvector image) or SQLite (local demo/tests) — same SQLAlchemy models.
Migrations: `backend/alembic/versions/0001_initial_schema.py` (upgrade + downgrade verified locally).

## ER diagram (Mermaid)

```mermaid
erDiagram
    DOCUMENTS ||--o{ DOCUMENT_PAGES : pages
    DOCUMENTS ||--o{ PROCESSING_JOBS : jobs
    DOCUMENTS ||--o{ INVOICES : extracts
    DOCUMENTS ||--o{ DOCUMENT_CHUNKS : chunks
    DOCUMENTS ||--o{ PROCESSING_HISTORY : history
    INVOICES ||--o{ INVOICE_LINE_ITEMS : has
    INVOICES ||--o{ VALIDATION_ERRORS : flags
    INVOICES ||--o{ MANUAL_CORRECTIONS : corrected_by
    CROSS_VERIFICATIONS }o--|| INVOICES : compares_a
    CROSS_VERIFICATIONS }o--|| INVOICES : compares_b
    DOCUMENTS {
        string id PK
        string original_filename
        string stored_filename
        string file_type
        string sha256 "indexed"
        enum status "queued|processing|completed|failed|partial"
        int page_count
        int sheet_count
        text extracted_text
        json processing_metadata
        json warnings
        string document_class
        datetime created_at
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
        string extraction_method "digital|ocr_*|spreadsheet|csv"
    }
    PROCESSING_JOBS {
        string id PK
        string document_id FK
        enum job_type
        enum status "queued|processing|completed|failed"
        int attempt
        float duration_seconds
        text error_message
    }
    INVOICES {
        string id PK
        string document_id FK
        string invoice_number "indexed"
        string invoice_number_normalized "indexed"
        string invoice_date
        string supplier_name "indexed"
        string customer_name
        decimal subtotal
        decimal tax
        decimal total
        string currency
        json confidence
        json source_references
        json raw_values
        json missing_fields
        boolean requires_manual_review
        string validation_status
        string duplicate_status
        string cross_verification_status
        string extraction_provider
    }
    INVOICE_LINE_ITEMS {
        string id PK
        string invoice_id FK
        string description
        decimal quantity
        decimal unit_price
        decimal tax
        decimal amount
        json source_reference
    }
    VALIDATION_ERRORS {
        string id PK
        string invoice_id FK
        string document_id FK
        string rule
        string field
        string severity "error|warning"
        text message
        string expected
        string actual
    }
    CROSS_VERIFICATIONS {
        string id PK
        string document_a_id FK
        string invoice_a_id FK
        string document_b_id FK
        string invoice_b_id FK
        float match_score
        text match_basis
        string verification_status
        json field_comparisons
        boolean requires_manual_review
    }
    MANUAL_CORRECTIONS {
        string id PK
        string invoice_id FK
        string field
        json original_value
        json corrected_value
        string corrected_by
        text note
    }
    PROCESSING_HISTORY {
        string id PK
        string document_id FK
        string job_id
        string event
        json detail
    }
    DOCUMENT_CHUNKS {
        string id PK
        string document_id FK
        int chunk_index
        json source_reference
        text text
        json embedding "vector as JSON; pgvector column in PG evolution"
        string embedding_provider
    }
```

## Notes
- All money columns are `NUMERIC(18,2)`; quantities `NUMERIC(18,4)` — never float.
- Indexes: document status/sha256, invoice number (raw + normalized), supplier, job status+created.
- Embeddings: stored as JSON float arrays (384-dim hashing locally, provider-sized via API).
  The Docker Postgres image is `pgvector/pgvector:pg16`; migrating `document_chunks.embedding`
  to a native `vector` column with an ANN index is the documented next step (search already
  isolates cosine scoring in `app/search/service.py`).
- Keyword search uses portable `ILIKE` + term-frequency ranking on both engines; on PostgreSQL
  this can be swapped for `tsvector` GIN full-text search behind the same service function.
