from pathlib import Path
from .pdf_processor import PDFProcessor
from .image_processor import ImageProcessor
from .excel_processor import ExcelProcessor
from .csv_processor import CSVProcessor


def get_processor(path: Path):
    ext = path.suffix.lower()
    if ext == ".pdf":
        return PDFProcessor(), "pdf"
    if ext in {".jpg", ".jpeg", ".png", ".tif", ".tiff"}:
        return ImageProcessor(), "image"
    if ext in {".xlsx", ".xls"}:
        return ExcelProcessor(), "excel"
    if ext == ".csv":
        return CSVProcessor(), "csv"
    return None, "unknown"
