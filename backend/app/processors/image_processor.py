from pathlib import Path
from ..schemas.schemas import UnifiedDocument, UnifiedPage
from .ocr_processor import ocr_image


class ImageProcessor:
    def process(self, path: Path, document_id: str, filename: str, deadline: float | None = None) -> UnifiedDocument:
        from PIL import Image, ImageOps
        warnings: list[str] = []
        try:
            pages_text = []
            page_objs = []
            with Image.open(path) as im:
                im.load()
                frames = []
                try:
                    n = getattr(im, "n_frames", 1)
                    for idx in range(n):
                        im.seek(idx)
                        frames.append(ImageOps.exif_transpose(im).convert("RGB"))
                except Exception:
                    frames = [im.convert("RGB")]
            for idx, frame in enumerate(frames, start=1):  # TIFF multi-page
                text, method, w = ocr_image(frame)
                warnings.extend(w)
                if not text.strip():
                    warnings.append(f"Frame {idx}: OCR produced no text (poor quality or blank)")
                pages_text.append(text)
                page_objs.append(UnifiedPage(kind="image", page_number=idx, text=text,
                                             extraction_method=method or "ocr_failed",
                                             metadata={"size": list(frame.size)}))
            full = "\n".join(pages_text)
            return UnifiedDocument(document_id=document_id, original_filename=filename, file_type="image",
                                   status="completed" if full.strip() else "partial",
                                   pages=page_objs, extracted_text=full, warnings=warnings,
                                   metadata={"frame_count": len(frames)})
        except Exception as e:
            return UnifiedDocument(document_id=document_id, original_filename=filename, file_type="image",
                                   status="failed", warnings=[f"Cannot process image: {e}"])
