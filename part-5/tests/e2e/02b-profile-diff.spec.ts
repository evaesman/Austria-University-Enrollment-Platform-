import { test, expect } from "@playwright/test";
import { signIn } from "./helpers";

test("changing a rule-relevant profile field shows a checklist diff before applying", async ({ page }) => {
  await signIn(page, "olga.ru.master@demo.local", "en");
  await page.goto("/en/app/profile");
  await page.locator("#germanLevel").selectOption("C1");
  await page.locator("#targetProgramId").selectOption({ label: "Economics (MSc) · EN" }); // Uni Wien → application rule changes
  await page.getByTestId("profile-save").click();
  await expect(page.getByTestId("diff-summary")).toContainText(/items added/);
  await page.getByTestId("diff-apply").click();
  await expect(page.getByText(/Checklist updated/)).toBeVisible();
  await page.goto("/en/app/checklist");
  await expect(page.locator('[data-testid=checklist-item][data-rule="A.application.univie"]')).toBeVisible();
  await expect(page.locator('[data-testid=checklist-item][data-rule="A.application.other"]')).toHaveCount(0);
});
