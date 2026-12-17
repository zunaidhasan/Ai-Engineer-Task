"""Render a simple, readable architecture SVG (mirrors docs/architecture.mmd)."""
from pathlib import Path

W, H = 1240, 620
B = []
def box(x, y, w, h, title, sub, fill="#eef2ff", stroke="#4f46e5"):
    B.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{stroke}" stroke-width="1.5"/>')
    B.append(f'<text x="{x+w/2}" y="{y+24}" text-anchor="middle" font-size="15" font-weight="700" fill="#1e1b4b" font-family="Segoe UI,Arial">{title}</text>')
    for i, line in enumerate(sub.split("\n")):
        B.append(f'<text x="{x+w/2}" y="{y+46+i*18}" text-anchor="middle" font-size="12" fill="#475569" font-family="Segoe UI,Arial">{line}</text>')

def arrow(x1, y1, x2, y2, label=""):
    B.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="#64748b" stroke-width="1.8" marker-end="url(#arr)"/>')
    if label:
        B.append(f'<text x="{(x1+x2)/2}" y="{(y1+y2)/2-6}" text-anchor="middle" font-size="11" fill="#64748b" font-family="Segoe UI,Arial">{label}</text>')

def group(x, y, w, h, label):
    B.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="14" fill="none" stroke="#cbd5e1" stroke-dasharray="6 4"/>')
    B.append(f'<text x="{x+14}" y="{y+22}" font-size="13" font-weight="700" fill="#64748b" font-family="Segoe UI,Arial">{label}</text>')

group(20, 20, 250, 300, "FRONTEND — Next.js :3000")
box(40, 60, 210, 110, "DocIntel UI", "Dashboard · Upload\nDocuments · Invoices\nValidation · Verification\nReview · Search · Jobs")
box(40, 210, 210, 80, "TanStack Query", "real API calls only\n(no mock data)", fill="#ecfeff", stroke="#0891b2")

group(330, 20, 300, 300, "BACKEND — FastAPI :8000")
box(350, 60, 260, 90, "File ingestion", "MIME + magic-byte + size\nsafe names · no path traversal")
box(350, 180, 260, 110, "Processing pipeline", "run_document_job()\n(Celery or inline transport)", fill="#fef9c3", stroke="#ca8a04")

group(690, 20, 260, 300, "PROCESSORS")
box(710, 50, 220, 60, "PDF — PyMuPDF", "digital + scanned pages", fill="#f0fdf4", stroke="#16a34a")
box(710, 120, 220, 60, "Image + OCR", "Tesseract / RapidOCR", fill="#f0fdf4", stroke="#16a34a")
box(710, 190, 220, 60, "Excel / CSV", "multi-sheet · sniffing", fill="#f0fdf4", stroke="#16a34a")
box(710, 260, 220, 45, "AI extraction + embeddings", "Pydantic JSON · retries", fill="#fdf2f8", stroke="#db2777")

group(1010, 20, 210, 300, "VALIDATION")
box(1030, 60, 170, 100, "Decimal rules", "required · arithmetic\nduplicates", fill="#fff7ed", stroke="#ea580c")
box(1030, 190, 170, 110, "Cross-verification", "PDF↔PDF · PDF↔Excel\nfield diffs · ambiguous\nflagged, never assumed", fill="#fff7ed", stroke="#ea580c")

group(330, 370, 890, 180, "DATA & INFRASTRUCTURE")
box(360, 420, 260, 100, "PostgreSQL + pgvector", "10 normalized tables\n(SQLite locally)", fill="#e0e7ff")
box(660, 420, 250, 100, "Redis + Celery", "async OCR/extraction jobs\nqueued → processing → done", fill="#fee2e2", stroke="#dc2626")
box(950, 420, 240, 100, "Search", "keyword + semantic\n(embeddings, fallback)", fill="#e0e7ff")

arrow(270, 115, 330, 115, "REST /api/v1")
arrow(270, 250, 330, 230)
arrow(610, 105, 690, 90)
arrow(610, 220, 690, 150)
arrow(610, 250, 690, 220)
arrow(610, 280, 690, 290)
arrow(950, 200, 1010, 130)
arrow(950, 290, 1010, 240)
arrow(480, 290, 480, 370)
arrow(785, 305, 785, 370)
arrow(1120, 320, 1120, 420)
arrow(700, 520, 620, 520)

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">
<defs><marker id="arr" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto"><path d="M0,0 L7,3 L0,6 Z" fill="#64748b"/></marker></defs>
<rect width="{W}" height="{H}" fill="#ffffff"/>
<text x="30" y="585" font-size="16" font-weight="700" fill="#0f172a" font-family="Segoe UI,Arial">AI-Powered Document Intelligence — system architecture</text>
{chr(10).join(B)}
</svg>'''
out = Path(__file__).parent.parent / "docs" / "architecture.svg"
out.write_text(svg, encoding="utf-8")
print("wrote", out)
