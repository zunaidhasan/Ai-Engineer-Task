import { test, expect } from "@playwright/test";
import { join } from "path";

const SAMPLE = join(__dirname, "..", "..", "sample_data");

async function upload(page: any, name: string) {
  await page.goto("/upload");
  await page.setInputFiles('input[type="file"]', join(SAMPLE, name));
  await page.getByRole("button", { name: /Upload .* file/ }).click();
  await expect(page.getByText("Queued", { exact: true }).first()).toBeVisible({ timeout: 20000 });
}

test("upload -> processing -> invoice detail -> correction -> search", async ({ page }) => {
  await upload(page, "invoice_001_digital.pdf");

  await page.goto("/documents");
  await expect(page.getByText("invoice_001_digital.pdf").first()).toBeVisible({ timeout: 20000 });
  await page.getByText("invoice_001_digital.pdf").first().click();
  await expect(page.getByText("INV-2025-001").first()).toBeVisible({ timeout: 30000 });

  await page.goto("/search");
  await page.getByPlaceholder(/Acme/).fill("Acme");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText(/invoice_001_digital\.pdf/).first()).toBeVisible({ timeout: 20000 });
});

test("dashboard renders backend stats", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Total documents")).toBeVisible();
  await expect(page.getByText("Success rate", { exact: true })).toBeVisible();
});

test("validation center shows flagged invoice", async ({ page }) => {
  await upload(page, "invoice_004_missing_and_wrong_total.pdf");
  await page.goto("/validation");
  await expect(page.getByText(/Manual review queue/)).toBeVisible();
  await expect(page.getByText("INV-2025-004").first()).toBeVisible({ timeout: 20000 });
});

test("manual correction persists and shows original vs corrected", async ({ page }) => {
  await upload(page, "invoice_004_missing_and_wrong_total.pdf");
  await page.goto("/invoices");
  await page.getByText("INV-2025-004").first().click();
  await expect(page.getByText("999.00").first()).toBeVisible({ timeout: 20000 });

  await page.getByRole("button", { name: "Correct values" }).click();
  const total = page.locator('input[aria-label="total"]');
  await total.fill("220.00");
  await page.getByRole("button", { name: "Save correction" }).click();
  await expect(page.getByText(/Correction saved/)).toBeVisible({ timeout: 20000 });
  await expect(page.getByText(/by ui-reviewer/).first()).toBeVisible();
  await expect(page.locator("li", { hasText: "by ui-reviewer" }).getByText("999.00").first()).toBeVisible(); // original preserved in history

  // Edit line item description & amount and verify readable structured history (no [object Object], no duplicate row)
  await page.getByRole("button", { name: "Correct values" }).click();
  await page.locator('input[aria-label="Line item 1 description"]').fill("Paper Ream Updated");
  await page.locator('input[aria-label="Paper Ream Updated amount"]').fill("200.00");
  await page.getByRole("button", { name: "Save correction" }).click();
  await expect(page.getByText(/Correction saved/)).toBeVisible({ timeout: 20000 });
  await expect(page.getByText("Paper Ream Updated").first()).toBeVisible();
  await expect(page.getByText("[object Object]")).toHaveCount(0);
});

test("job monitoring filters by status", async ({ page }) => {
  await page.goto("/jobs");
  await expect(page.getByRole("heading", { name: "Job Monitoring" })).toBeVisible();
  await page.getByRole("button", { name: /^failed/ }).click();
  await expect(page.getByRole("button", { name: /^failed/ })).toHaveClass(/bg-indigo-600/);
});

test("search filters and semantic mode work end-to-end", async ({ page }) => {
  await upload(page, "invoice_001_digital.pdf");
  await page.goto("/search");
  await page.getByRole("button", { name: /Filters/ }).click();
  await page.getByLabel("Supplier").fill("Acme");
  await page.getByLabel("Min total").fill("1000");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText(/invoice_001_digital\.pdf/).first()).toBeVisible({ timeout: 20000 });

  await page.getByRole("button", { name: "semantic" }).click();
  await page.getByLabel("Search query").fill("Acme supplies invoice");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText(/Semantic search/).first()).toBeVisible({ timeout: 20000 });
});

test("cross-verification runs and displays invoice numbers in history", async ({ page }) => {
  await upload(page, "invoice_001_digital.pdf");
  await upload(page, "financial_register.xlsx");
  await page.goto("/verification");
  await expect(page.getByRole("heading", { name: "Cross-Verification" })).toBeVisible();
  const docASelect = page.locator("#document-a");
  const docBSelect = page.locator("#document-b");
  const optA = docASelect.locator("option", { hasText: "invoice_001_digital.pdf" }).first();
  const optB = docBSelect.locator("option", { hasText: "financial_register.xlsx" }).first();
  await expect(optA).not.toContainText(/Queued|Processing/, { timeout: 20000 });
  await expect(optB).not.toContainText(/Queued|Processing/, { timeout: 20000 });
  const aVal = await optA.getAttribute("value");
  const bVal = await optB.getAttribute("value");
  expect(aVal).toBeTruthy();
  expect(bVal).toBeTruthy();
  await docASelect.selectOption(aVal!);
  await docBSelect.selectOption(bVal!);
  await page.getByRole("button", { name: "Run verification" }).click();
  await expect(page.getByText(/comparison.*recorded/).first()).toBeVisible({ timeout: 20000 });
  await expect(page.getByText(/INV-2025-001 vs INV-2025-001/).first()).toBeVisible({ timeout: 20000 });
});

test("document detail renders audit history card", async ({ page }) => {
  await upload(page, "invoice_001_digital.pdf");
  await page.goto("/documents");
  await page.getByText("invoice_001_digital.pdf").first().click();
  await expect(page.getByRole("heading", { name: "Processing & audit history" })).toBeVisible({ timeout: 20000 });
  await expect(page.getByText("Processing Completed").first()).toBeVisible({ timeout: 20000 });
});
