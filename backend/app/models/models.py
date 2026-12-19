import enum
import uuid
from datetime import datetime, timezone
from sqlalchemy import (Column, DateTime, Enum, Float, ForeignKey, Integer, JSON, Numeric,
                        String, Text, Boolean, Index)
from sqlalchemy.orm import relationship
from ..core.database import Base


def _uuid():
    return str(uuid.uuid4())


def _now():
    return datetime.now(timezone.utc)


class DocStatus(str, enum.Enum):
    queued = "queued"; processing = "processing"; completed = "completed"
    failed = "failed"; partial = "partial"


class JobType(str, enum.Enum):
    document_processing = "document_processing"
    validation = "validation"; verification = "verification"


class JobStatus(str, enum.Enum):
    queued = "queued"; processing = "processing"; completed = "completed"; failed = "failed"


class Document(Base):
    __tablename__ = "documents"
    id = Column(String(36), primary_key=True, default=_uuid)
    original_filename = Column(String(512), nullable=False)
    stored_filename = Column(String(512))
    file_type = Column(String(32))          # pdf|image|excel|csv
    file_extension = Column(String(16))
    mime_type = Column(String(128))
    file_size = Column(Integer)
    sha256 = Column(String(64), index=True)
    status = Column(Enum(DocStatus, native_enum=False, length=32), default=DocStatus.queued, index=True)
    page_count = Column(Integer, default=0)
    sheet_count = Column(Integer, default=0)
    extracted_text = Column(Text)
    processing_metadata = Column(JSON, default=dict)
    warnings = Column(JSON, default=list)
    error_message = Column(Text)
    document_class = Column(String(64))      # invoice|invoice_register|unknown|...
    created_at = Column(DateTime(timezone=True), default=_now)
    updated_at = Column(DateTime(timezone=True), default=_now, onupdate=_now)

    pages = relationship("DocumentPage", back_populates="document", cascade="all, delete-orphan")
    jobs = relationship("ProcessingJob", back_populates="document", cascade="all, delete-orphan")
    invoices = relationship("Invoice", back_populates="document", cascade="all, delete-orphan")
    chunks = relationship("DocumentChunk", back_populates="document", cascade="all, delete-orphan")
    history = relationship("ProcessingHistory", back_populates="document", cascade="all, delete-orphan")


class DocumentPage(Base):
    """Page / sheet / fragment level extracted content with source references."""
    __tablename__ = "document_pages"
    id = Column(String(36), primary_key=True, default=_uuid)
    document_id = Column(String(36), ForeignKey("documents.id"), nullable=False, index=True)
    kind = Column(String(16), default="page")   # page | sheet | image | rows
    page_number = Column(Integer)
    sheet_name = Column(String(256))
    text = Column(Text)
    tables = Column(JSON, default=list)
    rows = Column(JSON, default=list)
    extraction_method = Column(String(64))      # digital | ocr_tesseract | ocr_rapidocr | spreadsheet | csv
    metadata_json = Column(JSON, default=dict)
    created_at = Column(DateTime(timezone=True), default=_now)
    document = relationship("Document", back_populates="pages")


class ProcessingJob(Base):
    __tablename__ = "processing_jobs"
    id = Column(String(36), primary_key=True, default=_uuid)
    document_id = Column(String(36), ForeignKey("documents.id"), nullable=True, index=True)
    job_type = Column(Enum(JobType, native_enum=False, length=32), default=JobType.document_processing)
    status = Column(Enum(JobStatus, native_enum=False, length=16), default=JobStatus.queued, index=True)
    attempt = Column(Integer, default=1)
    error_message = Column(Text)
    duration_seconds = Column(Float)
    started_at = Column(DateTime(timezone=True))
    finished_at = Column(DateTime(timezone=True))
    created_at = Column(DateTime(timezone=True), default=_now)
    updated_at = Column(DateTime(timezone=True), default=_now, onupdate=_now)
    document = relationship("Document", back_populates="jobs")
    __table_args__ = (Index("ix_jobs_status_created", "status", "created_at"),)


class Invoice(Base):
    __tablename__ = "invoices"
    id = Column(String(36), primary_key=True, default=_uuid)
    document_id = Column(String(36), ForeignKey("documents.id"), nullable=False, index=True)
    invoice_number = Column(String(128), index=True)
    invoice_number_normalized = Column(String(128), index=True)
    invoice_date = Column(String(32))           # ISO normalized; original preserved in raw_values
    supplier_name = Column(String(512), index=True)
    customer_name = Column(String(512))
    subtotal = Column(Numeric(18, 2))
    tax = Column(Numeric(18, 2))
    total = Column(Numeric(18, 2))
    currency = Column(String(16))
    confidence = Column(JSON, default=dict)
    source_references = Column(JSON, default=dict)
    raw_values = Column(JSON, default=dict)
    missing_fields = Column(JSON, default=list)
    requires_manual_review = Column(Boolean, default=False)
    validation_status = Column(String(32), default="pending")  # valid|warning|invalid
    duplicate_status = Column(String(32), default="none")      # none|probable|confirmed
    cross_verification_status = Column(String(32), default="not_run")
    extraction_provider = Column(String(64))
    created_at = Column(DateTime(timezone=True), default=_now)
    updated_at = Column(DateTime(timezone=True), default=_now, onupdate=_now)

    document = relationship("Document", back_populates="invoices")
    line_items = relationship("InvoiceLineItem", back_populates="invoice", cascade="all, delete-orphan")
    validation_errors = relationship("ValidationError", back_populates="invoice", cascade="all, delete-orphan")
    corrections = relationship("ManualCorrection", back_populates="invoice", cascade="all, delete-orphan",
                               order_by="ManualCorrection.created_at.desc()")


class InvoiceLineItem(Base):
    __tablename__ = "invoice_line_items"
    id = Column(String(36), primary_key=True, default=_uuid)
    invoice_id = Column(String(36), ForeignKey("invoices.id"), nullable=False, index=True)
    description = Column(String(1024))
    quantity = Column(Numeric(18, 4))
    unit_price = Column(Numeric(18, 4))
    tax = Column(Numeric(18, 2))
    amount = Column(Numeric(18, 2))
    source_reference = Column(JSON, default=dict)
    invoice = relationship("Invoice", back_populates="line_items")


class ValidationError(Base):
    __tablename__ = "validation_errors"
    id = Column(String(36), primary_key=True, default=_uuid)
    invoice_id = Column(String(36), ForeignKey("invoices.id"), nullable=False, index=True)
    document_id = Column(String(36), ForeignKey("documents.id"), nullable=True, index=True)
    rule = Column(String(128))
    field = Column(String(128))
    severity = Column(String(16), default="error")   # error | warning
    message = Column(Text)
    expected = Column(Text); actual = Column(Text)
    created_at = Column(DateTime(timezone=True), default=_now)
    invoice = relationship("Invoice", back_populates="validation_errors")


class CrossVerification(Base):
    __tablename__ = "cross_verifications"
    id = Column(String(36), primary_key=True, default=_uuid)
    document_a_id = Column(String(36), ForeignKey("documents.id"), index=True)
    invoice_a_id = Column(String(36), ForeignKey("invoices.id"), nullable=True)
    document_b_id = Column(String(36), ForeignKey("documents.id"), nullable=True, index=True)
    invoice_b_id = Column(String(36), ForeignKey("invoices.id"), nullable=True)
    match_basis = Column(Text)       # explainable criteria used
    match_score = Column(Float)
    verification_status = Column(String(32))  # match|mismatch|partial|missing_record|ambiguous|no_candidate
    field_comparisons = Column(JSON, default=list)
    requires_manual_review = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), default=_now)


class ManualCorrection(Base):
    __tablename__ = "manual_corrections"
    id = Column(String(36), primary_key=True, default=_uuid)
    invoice_id = Column(String(36), ForeignKey("invoices.id"), nullable=False, index=True)
    field = Column(String(128)); line_item_id = Column(String(36), nullable=True)
    original_value = Column(JSON); corrected_value = Column(JSON)
    corrected_by = Column(String(128), default="reviewer")
    note = Column(Text)
    created_at = Column(DateTime(timezone=True), default=_now)
    invoice = relationship("Invoice", back_populates="corrections")


class ProcessingHistory(Base):
    __tablename__ = "processing_history"
    id = Column(String(36), primary_key=True, default=_uuid)
    document_id = Column(String(36), ForeignKey("documents.id"), nullable=False, index=True)
    job_id = Column(String(36), nullable=True)
    event = Column(String(128))
    detail = Column(JSON, default=dict)
    created_at = Column(DateTime(timezone=True), default=_now)
    document = relationship("Document", back_populates="history")


class DocumentChunk(Base):
    """Text chunk + embedding vector (JSON; pgvector column in Postgres deployment)."""
    __tablename__ = "document_chunks"
    id = Column(String(36), primary_key=True, default=_uuid)
    document_id = Column(String(36), ForeignKey("documents.id"), nullable=False, index=True)
    chunk_index = Column(Integer, default=0)
    source_reference = Column(JSON, default=dict)
    text = Column(Text)
    embedding = Column(JSON)
    embedding_provider = Column(String(64))
    created_at = Column(DateTime(timezone=True), default=_now)
    document = relationship("Document", back_populates="chunks")
