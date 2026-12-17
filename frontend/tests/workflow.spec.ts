import { test, expect } from "@playwright/test";
import { join } from "path";

const SAMPLE = join(__dirname, "..", "..", "sample_data");

async function upload(page: any, name: string) {
  await page.goto("/upload");
  await page.setInputFiles('input[type="file"]', join(SAMPLE, name));
  await page.getByRole("button", { name: /Upload .* file/ }).click();
  await expect(page.getByText(/Queued/)).toBeVisible({ timeout: 20000 });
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
  await expect(page.getByText(/by ui-reviewer/)).toBeVisible();
  await expect(page.getByText("999.00").first()).toBeVisible(); // original preserved in history
});

test("job monitoring filters by status", async ({ page }) => {
  await page.goto("/jobs");
  await expect(page.getByRole("heading", { name: "Job Monitoring" })).toBeVisible();
  await page.getByRole("button", { name: /^failed/ }).click();
  await expect(page.getByRole("button", { name: /^failed/ })).toHaveClass(/bg-indigo-600/);
});
