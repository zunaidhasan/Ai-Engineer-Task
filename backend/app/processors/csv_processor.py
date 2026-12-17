import csv
import io
from pathlib import Path
from ..schemas.schemas import UnifiedDocument, UnifiedPage

ENCODINGS = ["utf-8-sig", "utf-8", "latin-1", "cp1252"]


class CSVProcessor:
    def process(self, path: Path, document_id: str, filename: str, deadline: float | None = None) -> UnifiedDocument:
        warnings: list[str] = []
        raw = path.read_bytes()
        if not raw.strip():
            return UnifiedDocument(document_id=document_id, original_filename=filename, file_type="csv",
                                   status="failed", warnings=["CSV file is empty"])
        text = None
        encoding_used = ""
        for enc in ENCODINGS:
            try:
                text = raw.decode(enc)
                encoding_used = enc
                break
            except UnicodeDecodeError:
                continue
        if text is None:
            return UnifiedDocument(document_id=document_id, original_filename=filename, file_type="csv",
                                   status="failed", warnings=["Could not decode CSV with utf-8/latin-1/cp1252"])
        sample = text[:8192]
        try:
            dialect = csv.Sniffer().sniff(sample, delimiters=[",", ";", "\t", "|"])
        except Exception:
            dialect = csv.excel
            warnings.append("Delimiter sniffing failed; defaulting to comma")
        reader = csv.DictReader(io.StringIO(text), dialect=dialect)
        headers = reader.fieldnames or []
        rows = []
        for i, row in enumerate(reader, start=2):
            rec = {k: (v.strip() if isinstance(v, str) and v.strip() else None)
                   for k, v in row.items() if k is not None}
            rec["_row"] = i
            rows.append(rec)
        body = "\n".join(", ".join(f"{k}={v}" for k, v in r.items() if not k.startswith("_")) for r in rows)
        return UnifiedDocument(document_id=document_id, original_filename=filename, file_type="csv",
                               status="completed", extracted_text=body, warnings=warnings,
                               pages=[UnifiedPage(kind="rows", text=body, rows=rows,
                                                  extraction_method="csv",
                                                  metadata={"headers": headers, "row_count": len(rows)})],
                               metadata={"encoding": encoding_used, "delimiter": dialect.delimiter,
                                         "headers": headers})
