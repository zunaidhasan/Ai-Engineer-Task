"""Excel processor: every worksheet, header detection, merged/blank handling, sheet+row refs.
XLSX via openpyxl, XLS via python-calamine."""
import datetime
import re
import time
from decimal import Decimal
from pathlib import Path
from ..schemas.schemas import UnifiedDocument, UnifiedPage


def _clean(v):
    if v is None:
        return None
    if isinstance(v, datetime.datetime):
        if (v.hour, v.minute, v.second, v.microsecond) == (0, 0, 0, 0):
            return v.date().isoformat()
        return v.isoformat()
    if isinstance(v, (datetime.date, datetime.time)):
        return v.isoformat()
    if isinstance(v, Decimal):
        return str(v)
    if isinstance(v, (bytes, bytearray)):
        return v.decode("utf-8", errors="replace").strip() or None
    if isinstance(v, str):
        s = v.strip()
        return s if s else None
    return v


def _looks_like_header(row: list) -> bool:
    vals = [v for v in row if v is not None and str(v).strip() != ""]
    if len(vals) < 2:
        return False
    text_like = sum(1 for v in vals if isinstance(v, str) and re.search(r"[A-Za-z]", v))
    return text_like >= max(2, len(vals) // 2)


class ExcelProcessor:
    def process(self, path: Path, document_id: str, filename: str, deadline: float | None = None) -> UnifiedDocument:
        ext = path.suffix.lower()
        warnings: list[str] = []
        pages: list[UnifiedPage] = []
        text_parts: list[str] = []
        try:
            sheets: dict[str, list[list]] = {}
            if ext == ".xls":
                from python_calamine import CalamineWorkbook
                wb = CalamineWorkbook.from_path(str(path))
                for name in wb.sheet_names:
                    raw_rows = wb.get_sheet_by_name(name).to_python()
                    sheets[name] = [[_clean(v) for v in row] for row in raw_rows]
            else:
                import openpyxl
                wb = openpyxl.load_workbook(path, data_only=True, read_only=True)
                for ws in wb.worksheets:
                    rows = []
                    for row in ws.iter_rows(values_only=True):
                        rows.append([_clean(v) for v in row])
                    sheets[ws.title] = rows
                wb.close()
        except Exception as e:
            return UnifiedDocument(document_id=document_id, original_filename=filename, file_type="excel",
                                   status="failed", warnings=[f"Cannot parse spreadsheet: {e}"])
        for sheet_name, rows in sheets.items():
            if deadline is not None and time.time() > deadline:
                raise TimeoutError(f"Spreadsheet processing exceeded the job time limit at sheet '{sheet_name}'")
            headers = None
            dict_rows = []
            for r_idx, row in enumerate(rows, start=1):
                if all(v is None for v in row):
                    continue  # blank row
                if headers is None and _looks_like_header(row):
                    headers = [str(v).strip() if v is not None else f"col{i}" for i, v in enumerate(row, 1)]
                    continue
                if headers:
                    rec = {headers[i]: row[i] for i in range(min(len(headers), len(row)))}
                    rec["_row"] = r_idx
                    dict_rows.append(rec)
                else:
                    dict_rows.append({"_row": r_idx, "values": row})
            if headers is None:
                warnings.append(f"Sheet '{sheet_name}': no header row detected")
            text = f"[Sheet: {sheet_name}]\n" + "\n".join(
                ", ".join(f"{k}={v}" for k, v in r.items() if not k.startswith("_")) for r in dict_rows)
            text_parts.append(text)
            pages.append(UnifiedPage(kind="sheet", sheet_name=sheet_name, text=text,
                                     rows=dict_rows, extraction_method="spreadsheet",
                                     metadata={"headers": headers or [], "row_count": len(dict_rows)}))
        return UnifiedDocument(document_id=document_id, original_filename=filename, file_type="excel",
                               status="completed" if pages else "failed",
                               pages=pages, extracted_text="\n".join(text_parts), warnings=warnings,
                               metadata={"sheet_count": len(pages)})
