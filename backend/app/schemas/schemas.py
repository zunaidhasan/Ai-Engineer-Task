from decimal import Decimal
from typing import Any, Optional
from pydantic import BaseModel, Field


class LineItemIn(BaseModel):
    id: Optional[str] = None
    description: str = ""
    quantity: Optional[Decimal] = None
    unit_price: Optional[Decimal] = None
    tax: Optional[Decimal] = None
    amount: Optional[Decimal] = None
    source_reference: dict[str, Any] = {}


class ExtractedInvoice(BaseModel):
    """Target extraction contract (Task 2). Missing/uncertain = None, never invented."""
    invoice_number: Optional[str] = None
    invoice_date: Optional[str] = None          # normalized ISO date when parseable
    supplier_name: Optional[str] = None
    customer_name: Optional[str] = None
    subtotal: Optional[Decimal] = None
    tax: Optional[Decimal] = None
    total: Optional[Decimal] = None
    currency: Optional[str] = None
    line_items: list[LineItemIn] = []
    confidence: dict[str, float] = {}
    source_references: dict[str, Any] = {}
    raw_values: dict[str, Any] = {}
    missing_fields: list[str] = []
    requires_manual_review: bool = False
    document_class: str = "unknown"


class UnifiedPage(BaseModel):
    kind: str = "page"
    page_number: Optional[int] = None
    sheet_name: Optional[str] = None
    text: str = ""
    tables: list[Any] = []
    rows: list[dict[str, Any]] = []
    extraction_method: str = ""
    metadata: dict[str, Any] = {}


class UnifiedDocument(BaseModel):
    document_id: str
    original_filename: str
    file_type: str
    status: str = "completed"
    pages: list[UnifiedPage] = []
    extracted_text: str = ""
    warnings: list[str] = []
    metadata: dict[str, Any] = {}

    @property
    def page_count(self) -> int:
        return sum(1 for p in self.pages if p.kind in ("page", "image"))


class Paginated(BaseModel):
    items: list[Any]
    total: int
    page: int = 1
    page_size: int = 20


class CorrectionIn(BaseModel):
    fields: dict[str, Any] = {}
    line_items: Optional[list[LineItemIn]] = None
    corrected_by: str = "reviewer"
    note: Optional[str] = None


class VerificationRunIn(BaseModel):
    document_a_id: str
    document_b_id: Optional[str] = None   # None => auto-match against register/other docs


class ValidationRunIn(BaseModel):
    invoice_id: Optional[str] = None
    document_id: Optional[str] = None


class SemanticSearchIn(BaseModel):
    query: str
    limit: int = 10
    supplier: Optional[str] = None
    doc_type: Optional[str] = None
    status: Optional[str] = None
    date_from: Optional[str] = None
    date_to: Optional[str] = None
    min_total: Optional[str] = None
    max_total: Optional[str] = None
