"""PyMuPDF processor: digital text first, OCR per scanned page, bounded/batched,
page-by-page (never loads all rendered pages), per-page failure tracking."""
import io
import time
from pathlib import Path
from ..schemas.schemas import UnifiedDocument, UnifiedPage
from .ocr_processor import ocr_image, ocr_available

MIN_DIGITAL_CHARS = 20


class PDFProcessor:
    def process(self, path: Path, document_id: str, filename: str, deadline: float | None = None) -> UnifiedDocument:
        import pymupdf
        warnings: list[str] = []
        pages: list[UnifiedPage] = []
        try:
            doc = pymupdf.open(path)
        except Exception as e:
            return UnifiedDocument(document_id=document_id, original_filename=filename,
                                   file_type="pdf", status="failed",
                                   warnings=[f"Cannot open PDF: {e}"])
        if doc.needs_pass:
            doc.close()
            return UnifiedDocument(document_id=document_id, original_filename=filename,
                                   file_type="pdf", status="failed",
                                   warnings=["PDF is encrypted/password-protected"])
        ok_engine, engine_name = ocr_available()
        for i, page in enumerate(doc, start=1):  # streaming iteration, one page at a time
            if deadline is not None and time.time() > deadline:
                doc.close()
                raise TimeoutError(f"PDF processing exceeded the job time limit at page {i}")
            try:
                text = (page.get_text("text") or "").strip()
                method = "digital"
                tables = []
                try:
                    for t in page.find_tables().tables:
                        tables.append(t.extract())
                except Exception:
                    pass
                if len(text) < MIN_DIGITAL_CHARS:
                    # scanned page -> render just this page at bounded DPI and OCR it
                    if ok_engine:
                        pix = page.get_pixmap(dpi=200)
                        from PIL import Image
                        img = Image.open(io.BytesIO(pix.tobytes("png")))
                        ocr_text, method2, w = ocr_image(img)
                        warnings.extend(w)
                        if ocr_text:
                            text, method = ocr_text, method2
                        else:
                            warnings.append(f"Page {i}: scanned page, OCR produced no text")
                            method = method2 or "ocr_failed"
                    else:
                        warnings.append(f"Page {i}: no digital text and no OCR engine available")
                        method = "no_text"
                pages.append(UnifiedPage(kind="page", page_number=i, text=text, tables=tables,
                                         extraction_method=method,
                                         metadata={"chars": len(text)}))
            except Exception as e:
                warnings.append(f"Page {i} extraction failed: {e}")
                pages.append(UnifiedPage(kind="page", page_number=i, text="",
                                         extraction_method="failed", metadata={"error": str(e)}))
        n = len(doc)
        doc.close()
        if n == 0:
            return UnifiedDocument(document_id=document_id, original_filename=filename, file_type="pdf",
                                   status="failed", warnings=warnings + ["PDF has no pages"])
        full = "\n".join(p.text for p in pages)
        status = "completed" if full.strip() else "partial"
        if not full.strip():
            warnings.append("No text extracted from any page")
        return UnifiedDocument(document_id=document_id, original_filename=filename, file_type="pdf",
                               status=status, pages=pages, extracted_text=full, warnings=warnings,
                               metadata={"page_count": n, "ocr_engine": engine_name})
