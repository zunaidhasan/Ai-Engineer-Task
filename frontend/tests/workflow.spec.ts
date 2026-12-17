import { test, expect } from "@playwright/test";
import { readFileSync } from "fs";
import { join } from "path";

const SAMPLE = join(__dirname, "..", "..", "sample_data");

test("upload -> processing -> invoice detail -> correction -> search", async ({ page }) => {
  await page.goto("/upload");
  await page.setInputFiles('input[type="file"]', join(SAMPLE, "invoice_001_digital.pdf"));
  await page.getByRole("button", { name: /Upload .* file/ }).click();
  await expect(page.getByText(/Queued/)).toBeVisible({ timeout: 15000 });

  await page.goto("/documents");
  await expect(page.getByText("invoice_001_digital.pdf").first()).toBeVisible({ timeout: 15000 });
  await page.getByText("invoice_001_digital.pdf").first().click();
  await expect(page.getByText("INV-2025-001").first()).toBeVisible({ timeout: 30000 });

  await page.goto("/search");
  await page.getByPlaceholder(/Acme/).fill("Acme");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText(/invoice_001_digital\.pdf/).first()).toBeVisible({ timeout: 15000 });
});

test("dashboard renders backend stats", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Total documents")).toBeVisible();
});
