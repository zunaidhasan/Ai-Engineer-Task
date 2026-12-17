# Ambiguity detection prompt (v1.0)
Flag fields that are ambiguous: multiple candidate values, illegible OCR text,
conflicting totals, or formats admitting two readings. For each, set confidence
low, keep the raw text, and set requires_manual_review=true. Never resolve an
ambiguity by guessing.
