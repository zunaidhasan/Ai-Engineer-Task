"""Real OCR via pytesseract (preferred) or RapidOCR-ONNX (no binary needed).
Never fabricates text: if no engine is available, returns empty text + warning."""
import shutil
import numpy as np


def ocr_available() -> tuple[bool, str]:
    from ..core.config import get_settings
    if not get_settings().ocr_enabled:
        return False, ""  # OCR disabled by configuration (OCR_ENABLED=false)
    if shutil.which("tesseract"):
        try:
            import pytesseract  # noqa
            return True, "tesseract"
        except Exception:
            pass
    try:
        import rapidocr_onnxruntime  # noqa
        return True, "rapidocr"
    except Exception:
        return False, ""


_engine = None


def _rapid():
    global _engine
    if _engine is None:
        from rapidocr_onnxruntime import RapidOCR
        _engine = RapidOCR()
    return _engine


def preprocess_image(pil_image, binary: bool = True):
    """Grayscale, denoise, deskew (best-effort). Binarize for Tesseract; RapidOCR
    works best on natural grayscale, so binarization is skipped when binary=False."""
    try:
        import cv2
        img = cv2.cvtColor(np.array(pil_image.convert("RGB")), cv2.COLOR_RGB2BGR)
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        gray = cv2.fastNlMeansDenoising(gray, None, 10, 7, 21)
        # deskew (Tesseract path only; RapidOCR handles orientation internally and
        # aggressive rotation was observed to degrade its line detection)
        try:
            if not binary:
                raise RuntimeError("skip deskew")
            coords = cv2.findNonZero(cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)[1])
            if coords is not None and len(coords) > 100:
                angle = cv2.minAreaRect(coords)[-1]
                if angle < -45:
                    angle = 90 + angle
                if abs(angle) > 0.5:
                    h, w = gray.shape
                    M = cv2.getRotationMatrix2D((w // 2, h // 2), angle, 1.0)
                    gray = cv2.warpAffine(gray, M, (w, h), flags=cv2.INTER_CUBIC,
                                           borderMode=cv2.BORDER_REPLICATE)
        except Exception:
            pass
        if binary:
            gray = cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
                                         cv2.THRESH_BINARY, 31, 10)
        from PIL import Image
        return Image.fromarray(gray)
    except Exception:
        return pil_image.convert("L")


def ocr_image(pil_image, lang: str | None = None) -> tuple[str, str, list[str]]:
    """Returns (text, method, warnings)."""
    from ..core.config import get_settings
    lang = lang or get_settings().ocr_lang
    warnings: list[str] = []
    ok, engine = ocr_available()
    if not ok:
        warnings.append("OCR engine unavailable: install Tesseract (pytesseract) or rapidocr-onnxruntime")
        return "", "", warnings
    img = preprocess_image(pil_image, binary=(engine == "tesseract"))
    if engine == "tesseract":
        try:
            import pytesseract
            return pytesseract.image_to_string(img, lang=lang).strip(), "ocr_tesseract", warnings
        except Exception as e:
            warnings.append(f"Tesseract OCR failed: {e}")
            return "", "", warnings
    # RapidOCR path (accepts numpy array / path)
    try:
        result, _ = _rapid()(np.array(img.convert("RGB")))
        if not result:
            return "", "ocr_rapidocr", warnings
        # reading order: group boxes into lines by center-y, then x within a line
        def _cy(r):
            ys = [p[1] for p in r[0]]
            return sum(ys) / len(ys)
        def _h(r):
            ys = [p[1] for p in r[0]]
            return max(ys) - min(ys)
        boxes = sorted(result, key=lambda r: _cy(r))
        lines, cur = [], []
        for r in boxes:
            if cur and abs(_cy(r) - _cy(cur[-1])) > max(_h(r), _h(cur[-1])) * 0.6:
                lines.append(cur); cur = []
            cur.append(r)
        if cur:
            lines.append(cur)
        text_lines = []
        for line_boxes in lines:
            line_boxes.sort(key=lambda r: min(p[0] for p in r[0]))
            text_lines.append(" ".join(r[1] for r in line_boxes))
        return "\n".join(text_lines).strip(), "ocr_rapidocr", warnings
    except Exception as e:
        warnings.append(f"RapidOCR failed: {e}")
        return "", "", warnings
