# API Documentation

Base URL: `http://localhost:8000` · Interactive OpenAPI: `http://localhost:8000/docs`
All endpoints are under `/api/v1`. Errors: `{"detail": ...}` with proper HTTP status codes
(202 accepted/queued, 404 not found, 422 validation, 500 internal).

| Method & path | Purpose |
|---|---|
| `GET /health` | Liveness + DB/worker/provider status |
| `POST /documents/upload` (multipart `file`) | Upload one document → 202 `{document_id, job_id}`; streamed to disk in 1 MiB chunks with a hard size cap, extension+MIME+magic-byte checks |
| `POST /documents/upload/batch` (multipart `files[]`) | Batch upload (max 50 files), per-file isolation, `partial_success` flag |
| `GET /documents?page&page_size&status&file_type&q` | Paginated document list — includes `extraction_status` and `validation_status` |
| `GET /documents/{id}` | Document + pages/sheets content |
| `GET /documents/{id}/history` | Audit trail: processing events, archived artifacts on retry, corrections |
| `GET /documents/{id}/status` | Processing status + jobs |
| `GET /documents/{id}/results` | Document + extracted text + invoices + pages |
| `DELETE /documents/{id}` | Delete document, file, and dependent rows (validations, history, verification records referencing it) |
| `GET /invoices?supplier&validation_status&duplicate_status&manual_review&date_from&date_to&min_total&max_total` | Paginated invoices (all filters applied in SQL) |
| `GET /invoices/{id}` | Invoice + line items + correction history |
| `PATCH /invoices/{id}` | Manual correction `{fields, line_items, corrected_by, note}` — preserves originals, reruns validation; rejects unparseable money/date with 422, records only real changes |
| `GET /invoices/{id}/validation` | Validation errors + duplicate status for one invoice |
| `POST /validation/run` `{invoice_id?, document_id?}` | Rerun deterministic validation |
| `POST /verification/run` `{document_a_id, document_b_id?}` | Cross-verify pair, or auto-match when B omitted |
| `GET /verification/results` | Verification history with field comparisons (`verification_status`: `match`, `partial`, `mismatch`, `no_comparable_data`) |
| `GET /search?q=&supplier=&file_type=&status=&date_from=&date_to=&min_total=&max_total` | Keyword search with snippets (DB-level filtering against indexed SQLite schema) |
| `POST /search/semantic` `{query, limit, supplier?, doc_type?, status?, date_from?, date_to?, min_total?, max_total?}` | Semantic search over chunk embeddings with the same filters (keyword fallback if none indexed) |
| `GET /jobs?status=` · `GET /jobs/{id}` | Job monitoring |
| `POST /jobs/{id}/retry` | Reprocess a (failed) job → new attempt. Reprocessing is **idempotent**: prior derived rows (pages, invoices, line items, validations, chunks, corrections) are archived into `processing_history` and replaced, never duplicated |
| `GET /dashboard/stats` | Counts, success rate, activity, recent uploads/alerts (frontend dashboard) |

## Example
```bash
curl -F file=@sample_data/invoice_001_digital.pdf http://localhost:8000/api/v1/documents/upload
curl http://localhost:8000/api/v1/documents/<document_id>/results
curl -X POST http://localhost:8000/api/v1/search/semantic -H 'Content-Type: application/json' \
  -d '{"query":"supplier payments","limit":5}'
```
