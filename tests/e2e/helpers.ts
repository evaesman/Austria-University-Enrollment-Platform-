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
  await keepConsent(page);
}

/** Re-add the "essential only" choice after clearing cookies (see playwright.config.ts). */
export async function keepConsent(page: Page) {
  const url = new URL(process.env.E2E_BASE_URL ?? "http://localhost:3000");
  await page.context().addCookies([{ name: "consent", value: "essential", domain: url.hostname, path: "/" }]);
}

/** Answer the orientation quiz. `answers` maps question id → option id(s); every question needs one. */
export async function takeQuiz(page: Page, answers: Record<string, string | string[]>, locale = "en") {
  await page.goto(`/${locale}/quiz`);
  const ids = Object.keys(answers);
  for (const [i, id] of ids.entries()) {
    const q = page.locator(`[data-question="${id}"]`);
    await expect(q).toBeVisible();
    for (const opt of ([] as string[]).concat(answers[id]!)) await q.locator(`[data-option="${opt}"]`).click();
    await page.getByTestId(i === ids.length - 1 ? "quiz-finish" : "quiz-next").click();
  }
  await expect(page).toHaveURL(new RegExp(`/${locale}/quiz/result/`));
}

export const CS_QUIZ = {
  level: "BACHELOR", language: "DE", german: "A", budget: "MID", city: "Vienna",
  subjects: ["math", "informatics"], enjoy: "puzzles", strengths: ["logic"], workplace: "computer", career: "tech", project: "app",
};
