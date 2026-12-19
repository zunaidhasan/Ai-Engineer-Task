"""Add the indexes declared by the SQLAlchemy models.

Revision 0001 created only three indexes while the models declare indexes on
foreign keys, invoice lookup fields, and the job status/created_at pair used by
the job monitor. Align migrated databases (SQLite and PostgreSQL) with
``Base.metadata`` and replace the ad-hoc index name on
``invoices.invoice_number_normalized`` with the model's index name.
"""
from alembic import op

revision = "0003_model_indexes"
down_revision = "0002_validation_error_text"
branch_labels = None
depends_on = None

MODEL_INDEXES = [
    ("ix_document_pages_document_id", "document_pages", ["document_id"]),
    ("ix_processing_jobs_document_id", "processing_jobs", ["document_id"]),
    ("ix_processing_jobs_status", "processing_jobs", ["status"]),
    ("ix_jobs_status_created", "processing_jobs", ["status", "created_at"]),
    ("ix_invoices_document_id", "invoices", ["document_id"]),
    ("ix_invoices_invoice_number", "invoices", ["invoice_number"]),
    ("ix_invoices_invoice_number_normalized", "invoices", ["invoice_number_normalized"]),
    ("ix_invoices_supplier_name", "invoices", ["supplier_name"]),
    ("ix_invoice_line_items_invoice_id", "invoice_line_items", ["invoice_id"]),
    ("ix_validation_errors_invoice_id", "validation_errors", ["invoice_id"]),
    ("ix_validation_errors_document_id", "validation_errors", ["document_id"]),
    ("ix_cross_verifications_document_a_id", "cross_verifications", ["document_a_id"]),
    ("ix_cross_verifications_document_b_id", "cross_verifications", ["document_b_id"]),
    ("ix_manual_corrections_invoice_id", "manual_corrections", ["invoice_id"]),
    ("ix_processing_history_document_id", "processing_history", ["document_id"]),
    ("ix_document_chunks_document_id", "document_chunks", ["document_id"]),
]


def upgrade() -> None:
    # 0001 named this index ix_invoices_number; models expect the standard name.
    op.drop_index("ix_invoices_number", table_name="invoices")
    for name, table, columns in MODEL_INDEXES:
        op.create_index(name, table, columns)


def downgrade() -> None:
    for name, table, _columns in reversed(MODEL_INDEXES):
        op.drop_index(name, table_name=table)
    op.create_index("ix_invoices_number", "invoices", ["invoice_number_normalized"])
