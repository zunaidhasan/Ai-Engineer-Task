"""Initial schema: all document-intelligence tables (mirrors SQLAlchemy models)."""
from alembic import op
import sqlalchemy as sa

revision = "0001_initial"
down_revision = None

ENUM_TYPES = ["queued", "processing", "completed", "failed", "partial"]


def upgrade() -> None:
    op.create_table("documents",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("original_filename", sa.String(512), nullable=False),
        sa.Column("stored_filename", sa.String(512)),
        sa.Column("file_type", sa.String(32)), sa.Column("file_extension", sa.String(16)),
        sa.Column("mime_type", sa.String(128)), sa.Column("file_size", sa.Integer),
        sa.Column("sha256", sa.String(64)), sa.Column("status", sa.String(32), default="queued"),
        sa.Column("page_count", sa.Integer, default=0), sa.Column("sheet_count", sa.Integer, default=0),
        sa.Column("extracted_text", sa.Text()), sa.Column("processing_metadata", sa.JSON()),
        sa.Column("warnings", sa.JSON()), sa.Column("error_message", sa.Text()),
        sa.Column("document_class", sa.String(64)),
        sa.Column("created_at", sa.DateTime(timezone=True)), sa.Column("updated_at", sa.DateTime(timezone=True)))
    op.create_index("ix_documents_sha256", "documents", ["sha256"])
    op.create_index("ix_documents_status", "documents", ["status"])
    op.create_table("document_pages",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("document_id", sa.String(36), sa.ForeignKey("documents.id"), nullable=False),
        sa.Column("kind", sa.String(16), default="page"), sa.Column("page_number", sa.Integer),
        sa.Column("sheet_name", sa.String(256)), sa.Column("text", sa.Text()),
        sa.Column("tables", sa.JSON()), sa.Column("rows", sa.JSON()),
        sa.Column("extraction_method", sa.String(64)), sa.Column("metadata_json", sa.JSON()),
        sa.Column("created_at", sa.DateTime(timezone=True)))
    op.create_table("processing_jobs",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("document_id", sa.String(36), sa.ForeignKey("documents.id")),
        sa.Column("job_type", sa.String(32)), sa.Column("status", sa.String(16), default="queued"),
        sa.Column("attempt", sa.Integer, default=1), sa.Column("error_message", sa.Text()),
        sa.Column("duration_seconds", sa.Float()), sa.Column("started_at", sa.DateTime(timezone=True)),
        sa.Column("finished_at", sa.DateTime(timezone=True)),
        sa.Column("created_at", sa.DateTime(timezone=True)), sa.Column("updated_at", sa.DateTime(timezone=True)))
    op.create_table("invoices",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("document_id", sa.String(36), sa.ForeignKey("documents.id"), nullable=False),
        sa.Column("invoice_number", sa.String(128)), sa.Column("invoice_number_normalized", sa.String(128)),
        sa.Column("invoice_date", sa.String(32)), sa.Column("supplier_name", sa.String(512)),
        sa.Column("customer_name", sa.String(512)), sa.Column("subtotal", sa.Numeric(18, 2)),
        sa.Column("tax", sa.Numeric(18, 2)), sa.Column("total", sa.Numeric(18, 2)),
        sa.Column("currency", sa.String(16)), sa.Column("confidence", sa.JSON()),
        sa.Column("source_references", sa.JSON()), sa.Column("raw_values", sa.JSON()),
        sa.Column("missing_fields", sa.JSON()), sa.Column("requires_manual_review", sa.Boolean(), default=False),
        sa.Column("validation_status", sa.String(32), default="pending"),
        sa.Column("duplicate_status", sa.String(32), default="none"),
        sa.Column("cross_verification_status", sa.String(32), default="not_run"),
        sa.Column("extraction_provider", sa.String(64)),
        sa.Column("created_at", sa.DateTime(timezone=True)), sa.Column("updated_at", sa.DateTime(timezone=True)))
    op.create_index("ix_invoices_number", "invoices", ["invoice_number_normalized"])
    op.create_table("invoice_line_items",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("invoice_id", sa.String(36), sa.ForeignKey("invoices.id"), nullable=False),
        sa.Column("description", sa.String(1024)), sa.Column("quantity", sa.Numeric(18, 4)),
        sa.Column("unit_price", sa.Numeric(18, 4)), sa.Column("tax", sa.Numeric(18, 2)),
        sa.Column("amount", sa.Numeric(18, 2)), sa.Column("source_reference", sa.JSON()))
    op.create_table("validation_errors",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("invoice_id", sa.String(36), sa.ForeignKey("invoices.id"), nullable=False),
        sa.Column("document_id", sa.String(36), sa.ForeignKey("documents.id")),
        sa.Column("rule", sa.String(128)), sa.Column("field", sa.String(128)),
        sa.Column("severity", sa.String(16)), sa.Column("message", sa.Text()),
        sa.Column("expected", sa.String(256)), sa.Column("actual", sa.String(256)),
        sa.Column("created_at", sa.DateTime(timezone=True)))
    op.create_table("cross_verifications",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("document_a_id", sa.String(36), sa.ForeignKey("documents.id")),
        sa.Column("invoice_a_id", sa.String(36), sa.ForeignKey("invoices.id")),
        sa.Column("document_b_id", sa.String(36), sa.ForeignKey("documents.id")),
        sa.Column("invoice_b_id", sa.String(36), sa.ForeignKey("invoices.id")),
        sa.Column("match_basis", sa.Text()), sa.Column("match_score", sa.Float()),
        sa.Column("verification_status", sa.String(32)), sa.Column("field_comparisons", sa.JSON()),
        sa.Column("requires_manual_review", sa.Boolean(), default=False),
        sa.Column("created_at", sa.DateTime(timezone=True)))
    op.create_table("manual_corrections",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("invoice_id", sa.String(36), sa.ForeignKey("invoices.id"), nullable=False),
        sa.Column("field", sa.String(128)), sa.Column("line_item_id", sa.String(36)),
        sa.Column("original_value", sa.JSON()), sa.Column("corrected_value", sa.JSON()),
        sa.Column("corrected_by", sa.String(128)), sa.Column("note", sa.Text()),
        sa.Column("created_at", sa.DateTime(timezone=True)))
    op.create_table("processing_history",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("document_id", sa.String(36), sa.ForeignKey("documents.id"), nullable=False),
        sa.Column("job_id", sa.String(36)), sa.Column("event", sa.String(128)),
        sa.Column("detail", sa.JSON()), sa.Column("created_at", sa.DateTime(timezone=True)))
    op.create_table("document_chunks",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("document_id", sa.String(36), sa.ForeignKey("documents.id"), nullable=False),
        sa.Column("chunk_index", sa.Integer, default=0), sa.Column("source_reference", sa.JSON()),
        sa.Column("text", sa.Text()), sa.Column("embedding", sa.JSON()),
        sa.Column("embedding_provider", sa.String(64)), sa.Column("created_at", sa.DateTime(timezone=True)))
    # pgvector (PostgreSQL deployment): enable extension for future vector column migration;
    # embeddings currently stored as JSON vectors and compared in Python for engine portability.


def downgrade() -> None:
    for t in ["document_chunks", "processing_history", "manual_corrections", "cross_verifications",
              "validation_errors", "invoice_line_items", "invoices", "processing_jobs",
              "document_pages", "documents"]:
        op.drop_table(t)
