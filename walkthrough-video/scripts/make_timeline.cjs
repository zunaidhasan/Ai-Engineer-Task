/* Build src/timeline.json from narration.json + measured WAV durations + scene cut points. */
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");
const AUDIO_DIR = path.join(ROOT, "public", "audio");
const FFPROBE = path.join(
  ROOT,
  "node_modules",
  "@remotion",
  "compositor-win32-x64-msvc",
  "ffprobe.exe",
);
const spec = JSON.parse(fs.readFileSync(path.join(__dirname, "narration.json"), "utf8"));

const FPS = 30;
const LEAD_FRAMES = 22; // 0.73s before narration starts
const TAIL_FRAMES = 38; // 1.27s after narration ends
const FADE_FRAMES = 12; // 0.4s scene crossfade

// Scene cuts are in SECONDS FROM CHAPTER START (includes the 0.73s lead).
// Video clips play from frame 0; cuts leave ~0.5s crossfade inside the clip.
const SCENES = {
  intro: [
    { kind: "title", cut: 0, caption: "" },
  ],
  overview: [
    {
      kind: "image",
      cut: 0,
      src: "captures/01_dashboard_top.png",
      url: "localhost:3010",
      badge: "Fresh batch",
      caption: "8/8 processed · 10 invoices · 7 validation issues · 6 duplicates · 100% success",
    },
    {
      kind: "image",
      cut: 16.6,
      src: "captures/01_dashboard_lower.png",
      url: "localhost:3010",
      badge: "Live database",
      caption: "Processing activity + recent uploads + validation alerts, all computed from live DB",
    },
  ],
  upload: [
    {
      kind: "video",
      cut: 0,
      src: "captures/upload_flow.webm",
      url: "localhost:3010/upload",
      badge: "Recorded browser flow",
      caption: "9 files selected and uploaded as one batch",
    },
    {
      kind: "image",
      cut: 9.3,
      src: "captures/02_upload_results.png",
      url: "localhost:3010/upload",
      badge: "Batch response",
      caption: "8 of 9 files accepted · 1 rejected in isolation",
    },
    {
      kind: "image",
      cut: 17.6,
      src: "captures/02_upload_results.png",
      url: "localhost:3010/upload",
      badge: "Per-file validation",
      focus: { x: 0.48, y: 0.55, scale: 1.42 },
      caption: "Rejected: corrupt_invoice.txt — unsupported '.txt' extension; the valid files continue",
    },
  ],
  processing: [
    {
      kind: "video",
      cut: 0,
      src: "captures/processing_flow.webm",
      url: "localhost:3010/documents",
      badge: "Recorded browser flow",
      caption: "Documents list → Job Monitoring → scanned PDF detail",
    },
    {
      kind: "image",
      cut: 9.25,
      src: "captures/03_documents_completed.png",
      url: "localhost:3010/documents",
      badge: "8 / 8 completed",
      caption: "All 8 accepted files completed and extracted · 0 failed",
    },
    {
      kind: "image",
      cut: 16.6,
      src: "captures/03_jobs.png",
      url: "localhost:3010/jobs",
      badge: "Job Monitoring",
      caption: "15 ms CSV · 492 ms XLSX · 1.88 s digital PDF · 7.33 s scanned PDF",
    },
    {
      kind: "image",
      cut: 24.7,
      src: "captures/03_scanned_pdf_top.png",
      url: "localhost:3010/documents/08ce720d-…",
      badge: "OCR path",
      caption: "invoice_002_scanned.pdf · page 1: OCR RapidOCR · job Completed in 7.33 s",
    },
  ],
  invoice: [
    {
      kind: "image",
      cut: 0,
      src: "captures/04_invoice_001_top.png",
      url: "localhost:3010/invoices/1d7d83e0-…",
      badge: "INV-2025-001",
      caption: "Acme Supplies Ltd → Globex Corporation · 2025-01-15 · Subtotal 1000.00 · Tax 100.00 · Total 1100.00 USD",
    },
    {
      kind: "image",
      cut: 18.2,
      src: "captures/04_invoice_001_line_items.png",
      url: "localhost:3010/invoices/1d7d83e0-…",
      badge: "Line items",
      caption: "Widget A 2 × 250.00 = 500.00 · Widget B 5 × 100.00 = 500.00",
    },
    {
      kind: "image",
      cut: 26.2,
      src: "captures/04_invoice_001_line_items.png",
      url: "localhost:3010/invoices/1d7d83e0-…",
      badge: "Source & raw data",
      focus: { x: 0.5, y: 0.87, scale: 1.26 },
      caption: "Per-field source page + method, and untouched raw extractor values; missing stays missing",
    },
  ],
  validation: [
    {
      kind: "image",
      cut: 0,
      src: "captures/07_invoice_004_initial.png",
      url: "localhost:3010/invoices/d4523e26-…",
      badge: "Invalid",
      caption: "subtotal + tax = 200.00 != total = 999.00 (expected 200.00) · Tax missing",
    },
    {
      kind: "image",
      cut: 14.6,
      src: "captures/05_validation_center.png",
      url: "localhost:3010/validation",
      badge: "Validation Center",
      caption: "7 awaiting review · 2 validation problems · 6 duplicate invoices",
    },
    {
      kind: "image",
      cut: 27.6,
      src: "captures/07_review_queue.png",
      url: "localhost:3010/review",
      badge: "Manual Review",
      caption: "Same live queue — invoice 004 marked Invalid with missing tax field",
    },
  ],
  verification: [
    {
      kind: "video",
      cut: 0,
      src: "captures/verification_flow.webm",
      url: "localhost:3010/verification",
      badge: "Recorded browser flow",
      caption: "invoice 001 vs register, then invoice 004 vs register",
    },
    {
      kind: "image",
      cut: 6.75,
      src: "captures/06_verification_result.png",
      url: "localhost:3010/verification",
      badge: "Match · score 1.00",
      caption: "INV-2025-001 vs INV-2025-001 — all 8 fields match (invoice #, supplier, date, customer, currency, subtotal, tax, total)",
    },
    {
      kind: "image",
      cut: 20.5,
      src: "captures/06_verification_mismatch.png",
      url: "localhost:3010/verification",
      badge: "Partial · score 0.00",
      caption: "INV-2025-004 vs best candidate INV-2025-001 — total 999.00 vs 1100.00 (diff −101.00) · tax missing on one side",
    },
    {
      kind: "evalchecks",
      cut: 38.6,
      badge: "Evaluation checks",
      caption: "Both checks pass: 1100.00 row → match · 1150.00 row → total mismatch",
    },
  ],
  correction: [
    {
      kind: "video",
      cut: 0,
      src: "captures/correction_flow.webm",
      url: "localhost:3010/invoices/d4523e26-…",
      badge: "Recorded browser flow",
      caption: "Open invoice 004 → Correct values → tax 20.00, total 220.00 → Save",
    },
    {
      kind: "image",
      cut: 8.98,
      src: "captures/07_invoice_004_saved.png",
      url: "localhost:3010/invoices/d4523e26-…",
      badge: "Valid after correction",
      caption: "Tax 20.00 · Total 220.00 · validation reran automatically — no validation issues",
    },
    {
      kind: "image",
      cut: 19.8,
      src: "captures/07_invoice_004_history.png",
      url: "localhost:3010/invoices/d4523e26-…",
      badge: "Correction history",
      caption: "Total 999.00 → 220.00 · Tax null → 20.00 · corrected by ui-reviewer with note",
    },
  ],
  search: [
    {
      kind: "video",
      cut: 0,
      src: "captures/search_flow.webm",
      url: "localhost:3010/search",
      badge: "Recorded browser flow",
      caption: "Keyword 'Acme' then semantic 'supplier payments'",
    },
    {
      kind: "image",
      cut: 8.86,
      src: "captures/08_search_keyword.png",
      url: "localhost:3010/search",
      badge: "Keyword · 3 results",
      caption: "'Acme' → financial_register.xlsx, invoice_001_duplicate.pdf, invoice_001_digital.pdf; highlighted snippets",
    },
    {
      kind: "image",
      cut: 15.8,
      src: "captures/08_search_semantic.png",
      url: "localhost:3010/search",
      badge: "Semantic · 10 results",
      caption: "'supplier payments' → 10 ranked chunks by embedding similarity; falls back to keyword if unavailable",
    },
  ],
  api: [
    {
      kind: "image",
      cut: 0,
      src: "captures/09_api_docs.png",
      url: "localhost:8010/docs",
      badge: "FastAPI · OpenAPI 3.1",
      caption: "20 paths / 22 operations — documents, invoices, validation, verification, search",
    },
    {
      kind: "terminal",
      cut: 11.2,
      badge: "Clean-room verification",
      caption: "pytest 55 passed (40.80s) · Playwright E2E 8 passed (26.2s) · migrations & build exit 0",
    },
    {
      kind: "image",
      cut: 23.0,
      src: "captures/09_eval_report_outcomes.png",
      url: "docs/EVALUATION_REPORT.md — rendered",
      badge: "Measured report",
      caption: "scripts/evaluate.py on synthetic sample_data — deterministic rule_based extractor + RapidOCR",
    },
    {
      kind: "metrics",
      cut: 33.0,
      badge: "Evaluation results",
      caption: "docs/EVALUATION_REPORT.md — all listed metrics measured, unmeasured items labelled NOT MEASURED",
    },
  ],
  closing: [
    {
      kind: "limitations",
      cut: 0,
      badge: "Scope",
      caption: "Unmeasured items are explicitly labelled NOT MEASURED in docs/EVALUATION_REPORT.md",
    },
    {
      kind: "architecture",
      cut: 18.0,
      badge: "Architecture",
      caption: "docs/architecture.svg — API, document processing, extraction, validation, cross-verification, database",
    },
    {
      kind: "outro",
      cut: 27.0,
      caption: "",
    },
  ],
};

function probeDurationSec(file) {
  const out = execFileSync(
    FFPROBE,
    ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", file],
    { encoding: "utf8" },
  ).trim();
  return Number.parseFloat(out);
}

let totalFrames = 0;
const chapters = [];
let cursor = 0;

spec.chapters.forEach((chapter, idx) => {
  const audioPath = path.join(AUDIO_DIR, `${chapter.id}.wav`);
  const audioSec = probeDurationSec(audioPath);
  const audioFrames = Math.ceil(audioSec * FPS);
  const durationInFrames = LEAD_FRAMES + audioFrames + TAIL_FRAMES;
  const defs = SCENES[chapter.id];
  if (!defs) throw new Error(`No scene definitions for ${chapter.id}`);

  const scenes = defs.map((s, i) => {
    const startFrame = Math.round(s.cut * FPS);
    return { ...s, startFrame };
  });
  // Validate ordering and bounds
  scenes.forEach((s, i) => {
    if (i === 0 && s.startFrame !== 0) throw new Error(`${chapter.id}: first scene must start at 0`);
    if (i > 0 && s.startFrame <= scenes[i - 1].startFrame)
      throw new Error(`${chapter.id}: scene ${i} does not advance time`);
    if (s.startFrame >= durationInFrames - 15)
      throw new Error(
        `${chapter.id}: scene ${i} (${s.startFrame}f) too close to chapter end (${durationInFrames}f)`,
      );
  });

  chapters.push({
    ...chapter,
    index: idx,
    audioFile: `audio/${chapter.id}.wav`,
    audioFrames,
    leadFrames: LEAD_FRAMES,
    durationInFrames,
    startFrame: cursor,
    scenes,
  });
  cursor += durationInFrames;
  totalFrames = cursor;
});

const timeline = {
  generatedAt: new Date().toISOString(),
  fps: FPS,
  width: 1920,
  height: 1080,
  fadeFrames: FADE_FRAMES,
  leadFrames: LEAD_FRAMES,
  tailFrames: TAIL_FRAMES,
  totalFrames,
  totalSeconds: Number((totalFrames / FPS).toFixed(2)),
  chapters,
};

fs.writeFileSync(path.join(ROOT, "src", "timeline.json"), JSON.stringify(timeline, null, 2));
console.log(`Timeline written: ${timeline.totalSeconds}s (${totalFrames} frames @ ${FPS}fps)`);
for (const c of chapters) {
  console.log(
    `  ${String(c.index + 1).padStart(2, "0")} ${c.id.padEnd(12)} ${(c.durationInFrames / FPS)
      .toFixed(2)
      .padStart(6)}s  audio=${(c.audioFrames / FPS).toFixed(2)}s  scenes=${c.scenes
      .map((s) => `${s.kind}@${(s.startFrame / FPS).toFixed(1)}`)
      .join(", ")}`,
  );
}
