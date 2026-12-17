# API Documentation

Base URL: `http://localhost:8000` · Interactive OpenAPI: `http://localhost:8000/docs`
All endpoints are under `/api/v1`. Errors: `{"detail": ...}` with proper HTTP status codes
(202 accepted/queued, 404 not found, 422 validation, 500 internal).

| Method & path | Purpose |
|---|---|
| `GET /health` | Liveness + DB/worker/provider status |
| `POST /documents/upload` (multipart `file`) | Upload one document → 202 `{document_id, job_id}` |
| `POST /documents/upload/batch` (multipart `files[]`) | Batch upload, per-file isolation, `partial_success` flag |
| `GET /documents?page&page_size&status&file_type&q` | Paginated document list |
| `GET /documents/{id}` | Document + pages/sheets content |
| `GET /documents/{id}/status` | Processing status + jobs |
| `GET /documents/{id}/results` | Document + extracted text + invoices + pages |
| `DELETE /documents/{id}` | Delete document, file, and dependent rows |
| `GET /invoices?supplier&validation_status&manual_review&date_from&date_to` | Paginated invoices |
| `GET /invoices/{id}` | Invoice + line items + correction history |
| `PATCH /invoices/{id}` | Manual correction `{fields, line_items, corrected_by, note}` — preserves originals, reruns validation |
| `GET /invoices/{id}/validation` | Validation errors + duplicate status for one invoice |
| `POST /validation/run` `{invoice_id?, document_id?}` | Rerun deterministic validation |
| `POST /verification/run` `{document_a_id, document_b_id?}` | Cross-verify pair, or auto-match when B omitted |
| `GET /verification/results` | Verification history with field comparisons |
| `GET /search?q=&supplier=&file_type=&status=` | Keyword search with snippets |
| `POST /search/semantic` `{query, limit}` | Semantic search over chunk embeddings (keyword fallback if none indexed) |
| `GET /jobs?status=` · `GET /jobs/{id}` | Job monitoring |
| `POST /jobs/{id}/retry` | Reprocess a (failed) job → new attempt |
| `GET /dashboard/stats` | Counts, success rate, activity, recent uploads/alerts (frontend dashboard) |

## Example
```bash
curl -F file=@sample_data/invoice_001_digital.pdf http://localhost:8000/api/v1/documents/upload
curl http://localhost:8000/api/v1/documents/<document_id>/results
curl -X POST http://localhost:8000/api/v1/search/semantic -H 'Content-Type: application/json' \
  -d '{"query":"supplier payments","limit":5}'
```
