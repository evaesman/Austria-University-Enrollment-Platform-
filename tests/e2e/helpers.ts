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
  // Leave the app first so no in-flight request can re-set the session cookie after we clear it.
  await page.goto("about:blank");
  await page.context().clearCookies();
}
