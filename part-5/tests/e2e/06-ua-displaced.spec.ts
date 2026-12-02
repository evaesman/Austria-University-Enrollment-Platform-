import { test, expect } from "@playwright/test";
import { signIn } from "./helpers";

test("UA displaced student: no residence permit items, tuition waiver note shown", async ({ page }) => {
  await signIn(page, "oksana.ua.displaced@demo.local", "en");
  await page.goto("/en/app/checklist");
  await expect(page.getByTestId("checklist-item").first()).toBeVisible();
  for (const key of ["A.ru.permit", "A.ua.permit_route", "A.permit.funds", "A.permit.insurance", "A.permit.accommodation", "A.ru.visa_d"]) {
    await expect(page.locator(`[data-testid=checklist-item][data-rule="${key}"]`)).toHaveCount(0);
  }
  await expect(page.getByText("No student residence permit needed")).toBeVisible();
  await expect(page.locator('[data-testid=checklist-item][data-rule="A.ua.tuition_waiver"]')).toBeVisible();
  await expect(page.getByText("Tuition fee waiver for Ukrainian citizens")).toBeVisible();
  await expect(page.locator('[data-testid=checklist-item][data-rule="A.tuition"]')).toHaveCount(0);
});
