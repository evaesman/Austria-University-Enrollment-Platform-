import { test, expect } from "@playwright/test";
import { signIn } from "./helpers";

// e2e 3: student pays Part 1 (mock provider) → invoice PDF downloadable.
const IVAN = "ivan.ru.bachelor@demo.local";

test("student pays Part 1 (mock) and downloads the invoice PDF", async ({ page }) => {
  await signIn(page, IVAN, "en");
  await page.goto("/en/app/billing");
  const part1 = page.locator('[data-testid="payment-row"][data-kind="PART_1"]');
  await expect(part1).toHaveAttribute("data-status", "DUE");
  await expect(page.locator('[data-testid="payment-row"][data-kind="PART_2"]')).toHaveAttribute("data-status", "SCHEDULED");
  await expect(page.getByTestId("third-party-costs")).toContainText("Tuition fee");

  await part1.getByTestId("pay-button").click();
  await expect(page.getByTestId("payment-result")).toHaveAttribute("data-paid", "true");

  const download = page.waitForEvent("download");
  await page.getByTestId("success-invoice").click();
  const file = await download;
  const path = await file.path();
  const fs = await import("node:fs");
  const bytes = fs.readFileSync(path!);
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
  expect(bytes.length).toBeGreaterThan(5000);

  await page.goto("/en/app/billing");
  await expect(part1).toHaveAttribute("data-status", "PAID");
  await expect(page.getByTestId("invoice-list").getByTestId("invoice-download")).toHaveCount(1);
  // Paying again is not possible.
  await expect(part1.getByTestId("pay-button")).toHaveCount(0);
});
