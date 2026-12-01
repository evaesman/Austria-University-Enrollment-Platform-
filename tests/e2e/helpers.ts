import { expect, type Page } from "@playwright/test";

export const PASSWORD = "Demo1234!demo";

export async function signIn(page: Page, email: string, locale = "en") {
  await page.goto(`/${locale}/sign-in`);
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(PASSWORD);
  await page.getByTestId("signin-submit").click();
  await expect(page).not.toHaveURL(/sign-in/, { timeout: 30_000 });
}

export async function signOut(page: Page) {
  await page.context().clearCookies();
}
