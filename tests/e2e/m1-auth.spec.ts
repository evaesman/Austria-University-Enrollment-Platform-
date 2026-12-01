import { test, expect } from "@playwright/test";
import { signIn, signOut } from "./helpers";

const USERS = [
  { email: "admin@demo.local", area: /\/office\/cases$/ },
  { email: "rules@demo.local", area: /\/office\/rules$/ },
  { email: "senior@demo.local", area: /\/office\/cases$/ },
  { email: "agent.anna@demo.local", area: /\/office\/cases$/ },
  { email: "agent.max@demo.local", area: /\/office\/cases$/ },
  { email: "ivan.ru.bachelor@demo.local", area: /\/app$/ },
  { email: "olga.ru.master@demo.local", area: /\/app$/ },
  { email: "oksana.ua.displaced@demo.local", area: /\/app$/ },
  { email: "lena.erasmus@demo.local", area: /\/app$/ },
];
const LOCALES = ["ru", "uk", "en", "de"];

test.describe("M1: every seed user lands in the right area in all 4 languages", () => {
  for (const locale of LOCALES) {
    for (const u of USERS) {
      test(`${u.email} (${locale})`, async ({ page }) => {
        await signIn(page, u.email, locale);
        await expect(page).toHaveURL(new RegExp(`/${locale}`));
        await expect(page).toHaveURL(u.area);
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
        await signOut(page);
      });
    }
  }

  test("a student cannot open the back office, and an agent cannot open the student area", async ({ page }) => {
    await signIn(page, "ivan.ru.bachelor@demo.local");
    await page.goto("/en/office/cases");
    await expect(page).toHaveURL(/\/en\/app$/);
    await signOut(page);
    await signIn(page, "agent.anna@demo.local");
    await page.goto("/en/app");
    await expect(page).toHaveURL(/\/en\/office\/cases$/);
    await page.goto("/en/office/rules");
    await expect(page).toHaveURL(/\/en\/office\/cases$/);
  });

  test("wrong password shows an error", async ({ page }) => {
    await page.goto("/en/sign-in");
    await page.locator("#email").fill("admin@demo.local");
    await page.locator("#password").fill("wrong-password");
    await page.getByTestId("signin-submit").click();
    await expect(page.getByTestId("signin-error")).toBeVisible();
  });
});

test("sign-up creates a student with the preselected package and opens onboarding", async ({ page, request }) => {
  const email = `new.${Date.now()}@example.test`;
  await page.goto("/en/sign-up?track=A");
  await page.getByTestId("signup-package-GUIDED").check();
  await page.locator("#name").fill("Test Student");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill("Sup3rSecret!pw");
  await page.getByTestId("signup-accept").check();
  await page.getByTestId("signup-submit").click();
  await expect(page).toHaveURL(/\/en\/app\/profile/);
  // Verification email arrives in Mailpit
  const res = await request.get(`http://localhost:8025/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`);
  expect((await res.json()).messages_count).toBeGreaterThan(0);
});

test("magic link email is sent to an existing user", async ({ page, request }) => {
  await page.goto("/en/sign-in");
  await page.locator("#magic-email").fill("lena.erasmus@demo.local");
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByRole("status")).toBeVisible();
  const res = await request.get(`http://localhost:8025/api/v1/search?query=${encodeURIComponent("to:lena.erasmus@demo.local subject:\"Ihr Anmeldelink\"")}`);
  const found = await res.json();
  expect(found.messages_count).toBeGreaterThan(0);
  const msg = await (await request.get(`http://localhost:8025/api/v1/message/${found.messages[0].ID}`)).json();
  const link = /(http:\/\/localhost:3000\/api\/auth\/callback\/email\S+)/.exec(msg.Text)?.[1];
  expect(link).toBeTruthy();
  await page.goto(link!);
  await expect(page).toHaveURL(/\/app$/);
});
