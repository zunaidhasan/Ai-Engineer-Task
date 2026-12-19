import hashlib
import re
import uuid
from pathlib import Path

HEAD_BYTES = 8192
CHUNK_BYTES = 1024 * 1024

ALLOWED_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png", ".tif", ".tiff", ".xlsx", ".xls", ".csv"}
MIME_BY_EXT = {
    ".pdf": {"application/pdf"},
    ".jpg": {"image/jpeg"}, ".jpeg": {"image/jpeg"},
    ".png": {"image/png"},
    ".tif": {"image/tiff"}, ".tiff": {"image/tiff"},
    ".xlsx": {"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
              "application/octet-stream", "application/zip"},
    ".xls": {"application/vnd.ms-excel", "application/octet-stream"},
    ".csv": {"text/csv", "application/csv", "text/plain", "application/vnd.ms-excel", "application/octet-stream"},
}
# magic-byte prefixes per extension family
MAGIC = {
    ".pdf": b"%PDF",
    ".jpg": b"\xff\xd8\xff", ".jpeg": b"\xff\xd8\xff",
    ".png": b"\x89PNG\r\n\x1a\n",
    ".tif": b"II*\x00", ".tiff": b"II*\x00",
    ".xlsx": b"PK\x03\x04",
    ".xls": b"\xd0\xcf\x11\xe0",
}


def safe_filename(name: str) -> str:
    name = Path(name).name  # strip any path components (traversal protection)
    name = re.sub(r"[^A-Za-z0-9._-]", "_", name)
    return name or "unnamed"


def validate_upload(filename: str, content_type: str | None, data: bytes, max_bytes: int) -> list[str]:
    errors: list[str] = []
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        errors.append(f"Unsupported file extension '{ext}'. Allowed: {sorted(ALLOWED_EXTENSIONS)}")
    if len(data) == 0:
        errors.append("Empty file")
    if len(data) > max_bytes:
        errors.append(f"File exceeds size limit of {max_bytes} bytes")
    if ext in MAGIC and len(data) >= 4 and not data.startswith(MAGIC[ext]) and not (
        ext == ".tiff" and data.startswith(b"MM\x00*")):
        # CSV/XLS edge cases handled by extension check; magic mismatch => likely wrong/corrupt type
        if ext != ".csv":
            errors.append(f"File content does not match {ext} format (magic-byte check failed)")
    ct = content_type.split(";")[0].strip() if content_type else ""
    if ct and ct != "application/octet-stream" and ext in MIME_BY_EXT and ct not in MIME_BY_EXT[ext]:
        errors.append(f"MIME type '{content_type}' not allowed for {ext}")
    return errors


def validate_upload_meta(filename: str, content_type: str | None) -> list[str]:
    """Extension + declared MIME check, done before any bytes are written."""
    errors: list[str] = []
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        errors.append(f"Unsupported file extension '{ext}'. Allowed: {sorted(ALLOWED_EXTENSIONS)}")
    ct = content_type.split(";")[0].strip() if content_type else ""
    if ct and ct != "application/octet-stream" and ext in MIME_BY_EXT and ct not in MIME_BY_EXT[ext]:
        errors.append(f"MIME type '{content_type}' not allowed for {ext}")
    return errors


def validate_magic(filename: str, head: bytes) -> list[str]:
    ext = Path(filename).suffix.lower()
    if ext in MAGIC:
        expected = MAGIC[ext]
        is_tiff_be = ext in (".tif", ".tiff") and head.startswith(b"MM\x00*")
        if not head.startswith(expected) and not is_tiff_be:
            return [f"File content does not match {ext} format (magic-byte check failed)"]
    elif ext == ".csv" and b"\x00" in head:
        return ["File content appears to be binary, not valid CSV text"]
    return []


async def save_upload_stream(upload, dest: Path, max_bytes: int) -> tuple[int, str, bytes, list[str]]:
    """Stream an UploadFile to disk in bounded chunks, enforcing the size cap as we go.

    Returns (size, sha256_hex, head_bytes, errors). The destination file is removed when
    the cap is exceeded or the upload is empty, so oversized input never stays on disk and
    the whole body is never held in memory.
    """
    size = 0
    digest = hashlib.sha256()
    head = b""
    try:
        with dest.open("wb") as fh:
            while True:
                chunk = await upload.read(CHUNK_BYTES)
                if not chunk:
                    break
                size += len(chunk)
                if size > max_bytes:
                    fh.close()
                    dest.unlink(missing_ok=True)
                    return size, "", head, [f"File exceeds size limit of {max_bytes} bytes"]
                if len(head) < HEAD_BYTES:
                    head += chunk[: HEAD_BYTES - len(head)]
                digest.update(chunk)
                fh.write(chunk)
    except Exception:
        dest.unlink(missing_ok=True)
        raise
    if size == 0:
        dest.unlink(missing_ok=True)
        return 0, "", head, ["Empty file"]
    return size, digest.hexdigest(), head, []


def stored_path(storage_dir: Path, original_name: str) -> Path:
    ext = Path(original_name).suffix.lower()
    return storage_dir / f"{uuid.uuid4().hex}{ext}"
