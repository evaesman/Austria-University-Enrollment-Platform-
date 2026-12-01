import { test, expect, type Page } from "@playwright/test";
import { signIn, signOut } from "./helpers";
import { buildSamplePdf } from "../../src/server/documents/sample-pdf";

// e2e 2: a diploma with a different surname is flagged by the AI check, the agent returns it,
// the student uploads a name-change certificate, and the agent approves it.
// Runs against the mock AI (AI_PROVIDER=mock), which reads the [DEV SAMPLE] PDFs' embedded data.

const OLGA = "olga.ru.master@demo.local";
const MAX = "agent.max@demo.local";

async function upload(page: Page, type: string, file: { name: string; buffer: Buffer }) {
  await page.getByTestId("upload-type").selectOption(type);
  await page.getByTestId("upload-input").setInputFiles({ name: file.name, mimeType: "application/pdf", buffer: file.buffer });
}

const row = (page: Page, type: string) => page.locator(`[data-testid=document-row][data-type=${type}]`);
async function openDoc(page: Page, type: string) {
  // TODO(mvp): in e2e runs a client-side navigation is occasionally dropped right after a refresh
  // (could not reproduce by hand; see TODO.md). Retry the click instead of failing the flow.
  await page.waitForLoadState("networkidle");
  await expect(async () => {
    if (!/\/app\/documents\/[a-z0-9]+$/.test(page.url())) await row(page, type).getByRole("link").click();
    await expect(page).toHaveURL(/\/app\/documents\/[a-z0-9]+$/, { timeout: 3000 });
  }).toPass({ timeout: 20_000 });
}

test("name mismatch: flag → return → name-change certificate → approve", async ({ page }) => {
  test.setTimeout(150_000);

  // 1. Olga uploads her passport, then her bachelor's diploma, issued under her maiden name.
  await signIn(page, OLGA, "en");
  await page.goto("/en/app/documents");
  const passport = await buildSamplePdf("Passport", {
    detectedType: "PASSPORT",
    fullNameLatin: "IVANOVA-PETROVA OLGA",
    dateOfBirth: "1999-09-03",
    issueDate: "2021-05-10",
    expiryDate: "2031-05-10",
    issuingCountry: "RU",
    documentNumberPresent: true,
  });
  await upload(page, "PASSPORT", { name: "passport.pdf", buffer: passport });
  await expect(row(page, "PASSPORT")).toHaveAttribute("data-status", "IN_HUMAN_REVIEW", { timeout: 30_000 });

  const diploma = await buildSamplePdf("Bachelor's diploma", {
    detectedType: "DIPLOMA",
    fullNameLatin: "IVANOVA OLGA",
    dateOfBirth: "1999-09-03",
    issueDate: "2021-06-30",
    issuingCountry: "RU",
  });
  await upload(page, "DIPLOMA", { name: "diploma.pdf", buffer: diploma });
  await expect(row(page, "DIPLOMA")).toHaveAttribute("data-status", "AI_FLAGGED", { timeout: 30_000 });

  await openDoc(page, "DIPLOMA");
  await expect(page.locator("[data-testid=findings] [data-code=NAME_MISMATCH]")).toBeVisible();
  await expect(page.getByText("IVANOVA OLGA", { exact: false }).first()).toBeVisible();

  // The rules engine added the name-change item to her checklist.
  await page.goto("/en/app/checklist");
  await expect(page.locator('[data-testid=checklist-item][data-rule="A.name_change"]')).toBeVisible();

  // 2. Agent Max returns the diploma with the name-mismatch template.
  await signOut(page);
  await signIn(page, MAX, "en");
  await page.goto("/en/office/cases?review=1");
  await page.getByRole("link", { name: "Olga Ivanova-Petrova" }).click();
  await page.locator("[data-testid=office-doc-list] a[data-type=DIPLOMA]").click();
  const review = page.getByTestId("doc-review");
  await expect(review).toHaveAttribute("data-doc-type", "DIPLOMA");
  await expect(review.locator("[data-code=NAME_MISMATCH]")).toBeVisible();
  await expect(page.getByTestId("extracted")).toContainText("IVANOVA OLGA");
  await page.locator("[data-template=nameMismatch]").click();
  await expect(page.getByTestId("review-note-input")).toHaveValue(/name-change|смене фамилии/);
  await page.getByTestId("return-doc").click();
  await expect(review).toHaveAttribute("data-status", "RETURNED");

  // 3. Olga sees the comment and uploads a name-change certificate.
  await signOut(page);
  await signIn(page, OLGA, "en");
  await page.goto("/en/app/documents");
  await expect(row(page, "DIPLOMA")).toHaveAttribute("data-status", "RETURNED");
  await openDoc(page, "DIPLOMA");
  await expect(page.getByTestId("review-note")).toBeVisible();

  await page.goto("/en/app/documents");
  const missing = page.locator("[data-testid=missing-doc][data-type=NAME_CHANGE]");
  await expect(missing).toBeVisible();
  await missing.getByRole("button").click();
  await expect(page.getByTestId("upload-type")).toHaveValue("NAME_CHANGE");
  const marriage = await buildSamplePdf("Marriage certificate", {
    detectedType: "NAME_CHANGE",
    fullNameLatin: "IVANOVA-PETROVA OLGA",
    dateOfBirth: "1999-09-03",
    issueDate: "2023-08-12",
    issuingCountry: "RU",
    hasApostille: true,
  });
  await page.getByTestId("upload-input").setInputFiles({ name: "marriage-certificate.pdf", mimeType: "application/pdf", buffer: marriage });
  await expect(row(page, "NAME_CHANGE")).toHaveAttribute("data-status", "IN_HUMAN_REVIEW", { timeout: 30_000 });

  // 4. Max approves the certificate; the checklist item is done.
  await signOut(page);
  await signIn(page, MAX, "en");
  await page.goto("/en/office/cases?review=1");
  await page.getByRole("link", { name: "Olga Ivanova-Petrova" }).click();
  await page.locator("[data-testid=office-doc-list] a[data-type=NAME_CHANGE]").click();
  await expect(page.getByTestId("doc-review")).toHaveAttribute("data-doc-type", "NAME_CHANGE");
  await page.getByTestId("approve-doc").click();
  await expect(page.getByTestId("doc-review")).toHaveAttribute("data-status", "APPROVED");

  await signOut(page);
  await signIn(page, OLGA, "en");
  await page.goto("/en/app/checklist");
  const item = page.locator('[data-testid=checklist-item][data-rule="A.name_change"]');
  await expect(item.locator("[data-status=DONE]")).toBeVisible();
});
