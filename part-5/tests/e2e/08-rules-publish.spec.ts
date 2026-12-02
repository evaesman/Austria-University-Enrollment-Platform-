import { test, expect } from "@playwright/test";
import { signIn, signOut } from "./helpers";

test("rules owner edits a rule → impact preview → publish → affected student gets a notification", async ({ page }) => {
  await signIn(page, "rules@demo.local", "en");
  await expect(page).toHaveURL(/\/en\/office\/rules$/);
  await page.goto("/en/office/rules?q=A.ru.bank_warning");
  await page.locator('[data-testid=rule-row][data-key="A.ru.bank_warning"] a').first().click();
  await expect(page.getByTestId("rule-title-en")).toBeVisible();

  // Preview with a sample profile
  await page.getByTestId("preview-run").click();
  await expect(page.getByTestId("preview-result")).toBeVisible();

  // Edit → new draft version
  await page.getByTestId("rule-title-en").fill("Plan your proof of funds early (bank transfers can be slow)");
  await page.getByTestId("rule-save").click();
  await expect(page.getByTestId("rule-publish")).toBeVisible();

  // Publish with impact preview
  await page.getByTestId("rule-publish").click();
  await expect(page.getByTestId("impact-summary")).toContainText(/affects [1-9]\d* of \d+ open cases/);
  await page.getByTestId("confirm-publish").click();
  await expect(page.getByText(/Published\./)).toBeVisible();
  await signOut(page);

  // An affected student (Russian citizen) sees the change
  await signIn(page, "ivan.ru.bachelor@demo.local", "en");
  await page.getByTestId("notification-bell").click();
  await expect(page.getByText("A rule that affects your case changed. Your checklist was updated.").first()).toBeVisible();
  await page.goto("/en/app/checklist");
  await expect(page.getByText("Plan your proof of funds early (bank transfers can be slow)")).toBeVisible();
});
