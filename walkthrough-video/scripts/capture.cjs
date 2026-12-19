/* Capture real browser footage from the walkthrough instance (frontend :3010 -> backend :8010). */
const { createRequire } = require("node:module");
const path = require("node:path");
const fs = require("node:fs");

const requireFromFrontend = createRequire(path.resolve(__dirname, "../../frontend/package.json"));
const { chromium } = requireFromFrontend("playwright");

const REPO = path.resolve(__dirname, "../..");
const OUT = path.resolve(__dirname, "../public/captures");
const RAW = path.join(OUT, "rawvideo");
const SAMPLES = path.join(REPO, "sample_data");
const FRONTEND = "http://localhost:3010";
const BACKEND = "http://localhost:8010";

for (const dir of [OUT, RAW]) fs.mkdirSync(dir, { recursive: true });

const timeline = {};
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

async function api(pathname) {
  const res = await fetch(`${BACKEND}/api/v1${pathname}`);
  if (!res.ok) throw new Error(`GET ${pathname} -> ${res.status}`);
  return res.json();
}

async function settle(page, ms = 500) {
  await page.evaluate(() => document.fonts?.ready).catch(() => {});
  await page.waitForTimeout(ms);
}

async function shot(page, name) {
  await page.screenshot({ path: path.join(OUT, name), animations: "disabled" });
  log("shot", name);
}

async function waitForDocId(filename) {
  const docs = await api("/documents?page_size=100");
  const doc = docs.items.find((d) => d.original_filename === filename);
  if (!doc) throw new Error(`Document not found: ${filename}`);
  return doc.id;
}

async function waitForAllProcessed(timeoutMs = 180000) {
  const started = Date.now();
  for (;;) {
    const docs = await api("/documents?page_size=100");
    const active = docs.items.filter((d) => d.status === "queued" || d.status === "processing");
    log(
      "processing:",
      docs.items.length,
      "documents;",
      active.length,
      "active;",
      docs.items.map((d) => `${d.original_filename}=${d.status}`).join(", "),
    );
    if (!active.length) return docs;
    if (Date.now() - started > timeoutMs) throw new Error("Timed out waiting for processing");
    await new Promise((r) => setTimeout(r, 1000));
  }
}

async function startRecordedContext(browser, flowName) {
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
    recordVideo: { dir: RAW, size: { width: 1920, height: 1080 } },
  });
  const page = await context.newPage();
  const t0 = Date.now();
  timeline[flowName] = [];
  const mark = (label) => {
    const t = Number(((Date.now() - t0) / 1000).toFixed(2));
    timeline[flowName].push({ t, label });
    log(`[${flowName}]`, t, label);
  };
  page.on("console", (msg) => {
    if (msg.type() === "error") log(`[${flowName}] console error:`, msg.text());
  });
  return { context, page, mark };
}

async function finishRecordedContext({ context, page }, flowName) {
  const video = page.video();
  await context.close();
  if (video) {
    const target = path.join(OUT, `${flowName}.webm`);
    await video.saveAs(target);
    log("saved video", path.basename(target), fs.statSync(target).size, "bytes");
  }
}

async function pickOption(page, selector, text) {
  await page.waitForFunction(
    ({ selector, text }) =>
      Array.from(document.querySelectorAll(`${selector} option`)).some((o) => (o.textContent || "").includes(text)),
    { selector, text },
    { timeout: 30000 },
  );
  const value = await page
    .locator(`${selector} option`)
    .filter({ hasText: text })
    .first()
    .getAttribute("value");
  if (!value) throw new Error(`No option value for ${text}`);
  await page.selectOption(selector, value);
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const RESUME = process.env.RESUME_AFTER_UPLOAD === "1";
    let docsAfter;

    // ---------------------------------------------------------------- 2. Upload flow
    if (!RESUME) {
      log("=== UPLOAD FLOW ===");
      const rc = await startRecordedContext(browser, "upload_flow");
      const { page, mark } = rc;
      await page.goto(`${FRONTEND}/upload`, { waitUntil: "networkidle" });
      await page.getByRole("heading", { name: "Upload documents" }).waitFor();
      await settle(page, 1200);
      mark("upload page loaded");
      await shot(page, "02_upload_empty.png");

      const uploadFiles = [
        "invoice_001_digital.pdf",
        "invoice_002_scanned.pdf",
        "invoice_002_image.png",
        "invoice_003_multipage.pdf",
        "invoice_004_missing_and_wrong_total.pdf",
        "invoice_001_duplicate.pdf",
        "financial_register.xlsx",
        "financial_register.csv",
      ].map((f) => path.join(SAMPLES, f));
      uploadFiles.push(path.join(OUT, "corrupt_invoice.txt"));

      await page.setInputFiles('input[type="file"]', uploadFiles);
      await page.getByText(/9 files selected/).waitFor();
      await settle(page, 1200);
      mark("files selected (9)");
      await shot(page, "02_upload_selected.png");

      await page.getByRole("button", { name: /Upload 9 files/ }).click();
      mark("upload clicked");
      await page.getByText(/files accepted/).first().waitFor({ timeout: 60000 });
      await settle(page, 2000);
      mark("batch results shown");
      await shot(page, "02_upload_results.png");

      // Scroll down a bit so the full accepted/rejected list is visible in the recording.
      await page.mouse.wheel(0, 420);
      await settle(page, 1300);
      mark("results list scrolled");
      await shot(page, "02_upload_results_list.png");
      await finishRecordedContext(rc, "upload_flow");

      log("=== WAITING FOR ALL DOCUMENTS TO PROCESS ===");
      docsAfter = await waitForAllProcessed();
      const statsAfter = await api("/dashboard/stats");
      log("stats after upload:", JSON.stringify(statsAfter));
    } else {
      log("=== RESUME: skipping upload, using already processed documents ===");
      docsAfter = await waitForAllProcessed();
    }

    // ---------------------------------------------------------------- 3. Processing flow + shots
    {
      log("=== PROCESSING FLOW ===");
      const rc = await startRecordedContext(browser, "processing_flow");
      const { page, mark } = rc;
      await page.goto(`${FRONTEND}/documents`, { waitUntil: "networkidle" });
      await page.getByText("invoice_002_scanned.pdf").first().waitFor();
      await settle(page, 1600);
      mark("documents list");
      await shot(page, "03_documents_completed.png");

      await page.goto(`${FRONTEND}/jobs`, { waitUntil: "networkidle" });
      await page.getByRole("heading", { name: "Job Monitoring" }).waitFor();
      await page.getByText(/Document processing/i).first().waitFor();
      await settle(page, 1600);
      mark("jobs table");
      await shot(page, "03_jobs.png");

      const scannedId = await waitForDocId("invoice_002_scanned.pdf");
      await page.goto(`${FRONTEND}/documents/${scannedId}`, { waitUntil: "networkidle" });
      await page.getByRole("heading", { name: "invoice_002_scanned.pdf" }).waitFor();
      await page.getByText("Extracted text", { exact: true }).first().waitFor();
      await settle(page, 1200);
      mark("scanned document detail top");
      await shot(page, "03_scanned_pdf_top.png");

      await page.getByText("Extracted text", { exact: true }).first().scrollIntoViewIfNeeded();
      await page.mouse.wheel(0, 220);
      await page.getByText(/Rapidocr/i).first().waitFor({ timeout: 10000 }).catch(() => {});
      await settle(page, 1400);
      mark("scanned document extraction section");
      await shot(page, "03_scanned_pdf_extraction.png");
      await finishRecordedContext(rc, "processing_flow");
    }

    // Resolve invoice IDs from real document results.
    const inv1DocId = await waitForDocId("invoice_001_digital.pdf");
    const inv4DocId = await waitForDocId("invoice_004_missing_and_wrong_total.pdf");
    const inv1Results = await api(`/documents/${inv1DocId}/results`);
    const inv4Results = await api(`/documents/${inv4DocId}/results`);
    const inv1Id = inv1Results.invoices[0].id;
    const inv4Id = inv4Results.invoices[0].id;
    log("invoice ids:", { inv1Id, inv4Id });

    // ---------------------------------------------------------------- 4. Invoice 001 shots
    {
      log("=== INVOICE 001 SHOTS ===");
      const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
      const page = await context.newPage();
      await page.goto(`${FRONTEND}/invoices/${inv1Id}`, { waitUntil: "networkidle" });
      await page.getByRole("heading", { name: "INV-2025-001" }).waitFor();
      await page.getByText("Invoice fields", { exact: true }).first().waitFor();
      await settle(page, 900);
      await shot(page, "04_invoice_001_top.png");
      await page.getByText("Line items", { exact: true }).first().scrollIntoViewIfNeeded();
      await page.mouse.wheel(0, 160);
      await settle(page, 700);
      await shot(page, "04_invoice_001_line_items.png");
      await page.getByText("Source & raw data", { exact: true }).first().scrollIntoViewIfNeeded();
      await page.mouse.wheel(0, 100);
      await settle(page, 700);
      await shot(page, "04_invoice_001_sources.png");
      await context.close();
    }

    // ---------------------------------------------------------------- 5. Validation center + review queue
    {
      log("=== VALIDATION CENTER SHOTS ===");
      const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
      const page = await context.newPage();
      await page.goto(`${FRONTEND}/validation`, { waitUntil: "networkidle" });
      await page.getByRole("heading", { name: "Validation Center" }).waitFor();
      await page.getByText("INV-2025-004").first().waitFor({ timeout: 20000 });
      await settle(page, 900);
      await shot(page, "05_validation_center.png");
      await page.getByText("How issues are detected", { exact: true }).first().scrollIntoViewIfNeeded();
      await page.mouse.wheel(0, 160);
      await settle(page, 700);
      await shot(page, "05_validation_center_lower.png");

      await page.goto(`${FRONTEND}/review`, { waitUntil: "networkidle" });
      await page.getByRole("heading", { name: "Manual Review Queue" }).waitFor();
      await page.getByText("INV-2025-004").first().waitFor({ timeout: 20000 });
      await settle(page, 800);
      await shot(page, "07_review_queue.png");
      await context.close();
    }

    // ---------------------------------------------------------------- 6. Cross-verification flow
    {
      log("=== VERIFICATION FLOW ===");
      const rc = await startRecordedContext(browser, "verification_flow");
      const { page, mark } = rc;
      await page.goto(`${FRONTEND}/verification`, { waitUntil: "networkidle" });
      await page.getByRole("heading", { name: "Cross-Verification" }).waitFor();
      await pickOption(page, "#document-a", "invoice_001_digital.pdf");
      await pickOption(page, "#document-b", "financial_register.xlsx");
      await settle(page, 1300);
      mark("documents selected");
      await shot(page, "06_verification_setup.png");

      await page.getByRole("button", { name: "Run verification" }).click();
      mark("run clicked (invoice 001 vs register)");
      await page.getByText(/comparison.*recorded/).first().waitFor({ timeout: 30000 });
      await page.getByText(/INV-2025-001 vs INV-2025-001/).first().waitFor({ timeout: 30000 });
      await settle(page, 1800);
      mark("verification match shown");
      await shot(page, "06_verification_result.png");

      // Second real run: invoice 004 vs the same register -> best row is INV-2025-001 and fields mismatch.
      await pickOption(page, "#document-a", "invoice_004_missing_and_wrong_total.pdf");
      await page.getByRole("button", { name: "Run verification" }).click();
      mark("run clicked (invoice 004 vs register)");
      await page.getByText(/INV-2025-004 vs INV-2025-001/).first().waitFor({ timeout: 30000 });
      await settle(page, 1600);
      const firstRun = page.locator("article").first();
      await firstRun.scrollIntoViewIfNeeded();
      await page.mouse.wheel(0, -120);
      await page.getByText(/INV-2025-004 vs INV-2025-001/).first().scrollIntoViewIfNeeded();
      await settle(page, 1100);
      mark("mismatch table shown");
      await shot(page, "06_verification_mismatch.png");
      await finishRecordedContext(rc, "verification_flow");
    }

    // ---------------------------------------------------------------- 7. Manual correction flow
    {
      log("=== CORRECTION FLOW ===");
      const rc = await startRecordedContext(browser, "correction_flow");
      const { page, mark } = rc;
      await page.goto(`${FRONTEND}/invoices/${inv4Id}`, { waitUntil: "networkidle" });
      await page.getByRole("heading", { name: "INV-2025-004" }).waitFor();
      await page.getByText("Validation issues", { exact: true }).first().waitFor();
      await page.getByText("999.00").first().waitFor();
      await settle(page, 1200);
      mark("invoice 004 initial state");
      await shot(page, "07_invoice_004_initial.png");

      await page.getByRole("button", { name: "Correct values" }).click();
      await page.locator('input[aria-label="tax"]').waitFor();
      await settle(page, 700);
      await page.locator('input[aria-label="tax"]').fill("20.00");
      await page.locator('input[aria-label="total"]').fill("220.00");
      await page
        .locator('input[aria-label="Correction note"]')
        .fill("Missing tax added (20.00) and total corrected to 220.00 after review.");
      await settle(page, 1200);
      mark("correction values entered");
      await shot(page, "07_invoice_004_editing.png");

      await page.getByRole("button", { name: "Save correction" }).click();
      await page.getByText(/Correction saved/).first().waitFor({ timeout: 30000 });
      await settle(page, 1500);
      mark("correction saved");
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      await settle(page, 600);
      await shot(page, "07_invoice_004_saved.png");

      await page.getByText("Correction history", { exact: true }).first().scrollIntoViewIfNeeded();
      await page.mouse.wheel(0, 120);
      await page.getByText("220.00").first().waitFor({ timeout: 10000 });
      await settle(page, 1300);
      mark("correction history visible");
      await shot(page, "07_invoice_004_history.png");
      await finishRecordedContext(rc, "correction_flow");
    }

    // ---------------------------------------------------------------- 8. Search flow
    {
      log("=== SEARCH FLOW ===");
      const rc = await startRecordedContext(browser, "search_flow");
      const { page, mark } = rc;
      await page.goto(`${FRONTEND}/search`, { waitUntil: "networkidle" });
      await page.getByRole("heading", { name: "Search", exact: true }).waitFor();
      await settle(page, 700);
      const query = page.getByLabel("Search query");
      await query.fill("Acme");
      await settle(page, 500);
      await page.getByRole("button", { name: "Search", exact: true }).click();
      await page.getByRole("link", { name: "invoice_001_digital.pdf" }).first().waitFor({ timeout: 20000 });
      await page.waitForTimeout(1200);
      log("keyword status:", await page.locator('[role="status"]').first().innerText());
      await settle(page, 1000);
      mark("keyword search results");
      await shot(page, "08_search_keyword.png");

      await page.getByRole("button", { name: "semantic" }).click();
      await query.fill("supplier payments");
      await settle(page, 500);
      await page.getByRole("button", { name: "Search", exact: true }).click();
      await page.getByText("Semantic match", { exact: true }).first().waitFor({ timeout: 20000 });
      await page.waitForTimeout(1200);
      log("semantic status:", await page.locator('[role="status"]').first().innerText());
      await settle(page, 1000);
      mark("semantic search results");
      await shot(page, "08_search_semantic.png");
      await finishRecordedContext(rc, "search_flow");
    }

    // ---------------------------------------------------------------- 1. Dashboard shots (final state)
    {
      log("=== DASHBOARD SHOTS ===");
      const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
      const page = await context.newPage();
      await page.goto(`${FRONTEND}/`, { waitUntil: "networkidle" });
      await page.getByText("Total documents").waitFor();
      await page.getByText("Processing activity").waitFor();
      await settle(page, 1800);
      await shot(page, "01_dashboard_top.png");
      await page.getByText("Recent uploads", { exact: true }).first().scrollIntoViewIfNeeded();
      await page.mouse.wheel(0, 160);
      await settle(page, 900);
      await shot(page, "01_dashboard_lower.png");
      await context.close();
    }

    // ---------------------------------------------------------------- 9. API docs + evaluation report
    {
      log("=== API DOCS + REPORT SHOTS ===");
      const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
      const page = await context.newPage();
      await page.goto(`${BACKEND}/docs`, { waitUntil: "networkidle" });
      await page.locator(".swagger-ui .opblock").first().waitFor({ timeout: 30000 });
      await settle(page, 1200);
      await shot(page, "09_api_docs.png");

      await page.goto(`file:///${path.join(OUT, "eval_report.html").replace(/\\/g, "/")}`, {
        waitUntil: "networkidle",
      });
      await settle(page, 700);
      await shot(page, "09_eval_report_top.png");
      await page.getByText("Per-document outcomes", { exact: true }).scrollIntoViewIfNeeded();
      await settle(page, 500);
      await shot(page, "09_eval_report_outcomes.png");
      await page.getByText("Limitations", { exact: true }).scrollIntoViewIfNeeded();
      await settle(page, 500);
      await shot(page, "09_eval_report_limitations.png");
      await context.close();
    }

    // Save final real stats snapshot for the video data/scene.
    const finalStats = await api("/dashboard/stats");
    const invoices = await api("/invoices?page_size=100");
    const verification = await api("/verification/results?page_size=100");
    const inv4Final = await api(`/invoices/${inv4Id}`);
    const inv1Final = await api(`/invoices/${inv1Id}`);
    fs.writeFileSync(
      path.join(OUT, "walkthrough_data.json"),
      JSON.stringify(
        {
          capturedAt: new Date().toISOString(),
          frontendBase: FRONTEND,
          backendBase: BACKEND,
          stats: finalStats,
          documentCount: docsAfter.total,
          invoicesTotal: invoices.total,
          verificationSummary: verification.items?.[0] || null,
          invoice1: {
            invoice_number: inv1Final.invoice_number,
            supplier_name: inv1Final.supplier_name,
            total: inv1Final.total,
            validation_status: inv1Final.validation_status,
            line_items: inv1Final.line_items?.length,
          },
          invoice4: {
            invoice_number: inv4Final.invoice_number,
            total: inv4Final.total,
            tax: inv4Final.tax,
            validation_status: inv4Final.validation_status,
            missing_fields: inv4Final.missing_fields,
            requires_manual_review: inv4Final.requires_manual_review,
            corrections: inv4Final.corrections?.map((c) => ({
              field: c.field,
              original_value: c.original_value,
              corrected_value: c.corrected_value,
              corrected_by: c.corrected_by,
              note: c.note,
            })),
          },
          timeline,
        },
        null,
        2,
      ),
    );
    fs.writeFileSync(path.join(OUT, "timeline.json"), JSON.stringify(timeline, null, 2));
    log("=== DONE ===");
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error("CAPTURE FAILED:", err);
  process.exit(1);
});
