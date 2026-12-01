import { test, expect } from "@playwright/test";
import { signIn, PASSWORD } from "./helpers";

test("student exports their data as a ZIP and can schedule and cancel account deletion", async ({ page }) => {
  await signIn(page, "ivan.ru.bachelor@demo.local", "en");
  await page.goto("/en/app/profile");

  // Export: a ZIP with data.json and the uploaded passport.
  const res = await page.request.get("/api/account/export");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("application/zip");
  const zip = await res.body();
  expect(zip.subarray(0, 2).toString()).toBe("PK");
  expect(zip.includes(Buffer.from("data.json"))).toBe(true);
  expect(zip.includes(Buffer.from("documents/PASSPORT/v1-"))).toBe(true);

  // Deletion with a 7-day grace period, then cancel.
  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.locator("#delete-password").fill("wrong-password-1");
  await page.getByRole("button", { name: "Delete in 7 days" }).click();
  await expect(page.getByText("The password is not correct.")).toBeVisible();
  await page.locator("#delete-password").fill(PASSWORD);
  await page.getByRole("button", { name: "Delete in 7 days" }).click();
  await expect(page.getByTestId("deletion-scheduled")).toContainText("will be deleted on");
  await page.getByRole("button", { name: "Cancel deletion" }).click();
  await expect(page.getByTestId("deletion-scheduled")).toHaveCount(0);
});

test("only the student and their assigned agent can open a document file", async ({ page }) => {
  await signIn(page, "oksana.ua.displaced@demo.local", "en");
  await page.goto("/en/app/documents");
  await page.locator("[data-testid=document-row] a").first().click();
  const viewUrl = await page.locator("[data-testid=version-history] a").first().getAttribute("href");
  expect(viewUrl).toMatch(/^\/api\/documents\/[a-z0-9]+\/view$/);
  expect((await page.request.get(viewUrl!, { maxRedirects: 0 })).status()).toBe(302);

  // Agent Max is not assigned to Oksana: no access.
  await page.goto("about:blank");
  await page.context().clearCookies();
  await signIn(page, "agent.max@demo.local", "en");
  expect((await page.request.get(viewUrl!, { maxRedirects: 0 })).status()).toBe(404);

  // Agent Anna is: she gets a short-lived signed link.
  await page.goto("about:blank");
  await page.context().clearCookies();
  await signIn(page, "agent.anna@demo.local", "en");
  const ok = await page.request.get(viewUrl!, { maxRedirects: 0 });
  expect(ok.status()).toBe(302);
  expect(ok.headers()["location"]).toMatch(/X-Amz-Expires=300|\/api\/files\//);
});
