import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { PASSWORD, signIn } from "./helpers";

// M7: program finder, shortlist and S3 choice (compare, set target with preview).
const OKSANA = "oksana.ua.displaced@demo.local";
const LENA = "lena.erasmus@demo.local";
const db = new PrismaClient();
test.afterAll(() => db.$disconnect());

async function caseOf(email: string) {
  const u = await db.user.findUniqueOrThrow({ where: { email } });
  return db.case.findFirstOrThrow({ where: { studentId: u.id, deletedAt: null } });
}

test("program finder: filters, drawer, save after sign-in, compare and set as target", async ({ page }) => {
  await page.goto("/en/programs");
  await page.getByTestId("filter-field").selectOption("computer_science");
  await page.getByTestId("filter-degree").selectOption("MASTER");
  await page.getByTestId("filter-apply").click();
  await expect(page).toHaveURL(/field=computer_science/);
  const masters = await db.program.count({ where: { field: "computer_science", degree: "MASTER" } });
  await expect(page.getByTestId("program-row")).toHaveCount(masters);

  // Drawer: requirements, windows, source, last checked.
  const tuwien = await db.program.findFirstOrThrow({ where: { field: "computer_science", degree: "MASTER", university: { key: "tuwien" } } });
  await page.locator(`[data-program="${tuwien.id}"]`).getByTestId("program-open").click();
  const drawer = page.getByTestId("program-drawer");
  await expect(drawer).toBeVisible();
  await expect(drawer.getByTestId("program-requirements")).toContainText("English B2");
  await expect(drawer.getByTestId("program-windows")).toContainText("Winter semester");
  await expect(drawer.getByTestId("program-last-checked")).toBeVisible();

  // Visitors sign in first; the save happens on return.
  await drawer.getByTestId("save-shortlist").click();
  await expect(page).toHaveURL(/sign-in\?callbackUrl=/);
  await page.locator("#email").fill(OKSANA);
  await page.locator("#password").fill(PASSWORD);
  await page.getByTestId("signin-submit").click();
  await expect(page).toHaveURL(new RegExp(`/en/programs\\?.*program=${tuwien.id}`));
  await expect(page.getByTestId("save-shortlist")).toHaveAttribute("data-saved", "1");
  await expect(page).not.toHaveURL(/save=1/);
  const oksana = await db.user.findUniqueOrThrow({ where: { email: OKSANA } });
  expect(await db.shortlist.count({ where: { userId: oksana.id, programId: tuwien.id, deletedAt: null } })).toBe(1);

  // Save a second program while signed in.
  const jku = await db.program.findFirstOrThrow({ where: { field: "computer_science", degree: "MASTER", university: { key: "jku" } } });
  await page.goto(`/en/programs?program=${jku.id}`);
  await page.getByTestId("save-shortlist").click();
  await expect(page.getByTestId("save-shortlist")).toHaveAttribute("data-saved", "1");

  // S3: compare both, then set one as target.
  await page.goto("/en/app/choice");
  const items = page.getByTestId("choice-item");
  await expect(items).toHaveCount(2);
  await page.getByTestId("compare-check").first().check();
  await page.getByTestId("compare-check").nth(1).check();
  await page.getByTestId("compare-submit").click();
  await expect(page.getByTestId("compare-view").getByTestId("compare-col")).toHaveCount(2);

  const row = page.locator(`[data-testid=choice-item][data-program="${jku.id}"]`);
  await row.getByTestId("set-target").click();
  // A preview appears when the checklist changes; otherwise the target is set right away.
  const apply = page.getByTestId("diff-apply");
  await expect(apply.or(row.getByTestId("target-badge"))).toBeVisible();
  if (await apply.isVisible()) await apply.click();
  await expect(row.getByTestId("target-badge")).toBeVisible();
  await expect(page.getByTestId("current-target-name")).toContainText("Artificial Intelligence (MSc)");
  const c = await caseOf(OKSANA);
  expect(c.targetProgramId).toBe(jku.id);
  expect(await db.caseEvent.count({ where: { caseId: c.id, kind: "TARGET_CHANGED" } })).toBe(1);

  // Remove the other one.
  await page.locator(`[data-testid=choice-item][data-program="${tuwien.id}"]`).getByTestId("shortlist-remove").click();
  await expect(items).toHaveCount(1);
});

test("Erasmus choice: partner list filter, shortlist and target", async ({ page }) => {
  await signIn(page, LENA, "en");
  await page.goto("/en/app/choice");
  await expect(page.getByTestId("partner-row")).toHaveCount(8);
  // Lena's seeded target is in Finland; pick Sweden.
  await page.getByTestId("partner-country").selectOption("SE");
  await page.getByRole("button", { name: "Filter" }).click();
  await expect(page.getByTestId("partner-row")).toHaveCount(1);
  await page.getByTestId("save-partner").click();
  const item = page.getByTestId("choice-item").filter({ hasText: "Lund" });
  await expect(item).toBeVisible();
  await item.getByTestId("set-target").click();
  const apply = page.getByTestId("diff-apply");
  await expect(apply.or(item.getByTestId("target-badge"))).toBeVisible();
  if (await apply.isVisible()) await apply.click();
  await expect(page.getByTestId("current-target-name")).toContainText("Lund");
  const partner = await db.erasmusPartner.findFirstOrThrow({ where: { country: "SE" } });
  expect((await caseOf(LENA)).targetErasmusPartnerId).toBe(partner.id);
});

async function mailpitMessages(request: import("@playwright/test").APIRequestContext, to: string) {
  const r = await request.get(`http://localhost:8025/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`);
  return (await r.json()).messages as { ID: string; Subject: string; Attachments: number }[];
}
async function attachmentsOf(request: import("@playwright/test").APIRequestContext, id: string) {
  const r = await request.get(`http://localhost:8025/api/v1/message/${id}`);
  return (await r.json()).Attachments as { FileName: string; ContentType: string; PartID: string }[];
}

test("free checklist: real rules preview, PDF download, email with PDF", async ({ page, request }) => {
  await page.goto("/en/free-checklist");
  await page.getByTestId("free-citizenship-RU").check();
  await page.getByTestId("free-degree").selectOption("BACHELOR");
  await page.getByTestId("free-university").selectOption("univie");
  await page.getByText("More details").click();
  await page.getByTestId("free-language").selectOption("DE");
  await page.getByTestId("free-german").selectOption("A2");
  await page.getByTestId("free-generate").click();
  const result = page.getByTestId("free-result");
  await expect(result).toBeVisible();
  for (const key of ["A.school.apostille", "A.german.vwu", "A.school.supplementary_exams"]) {
    await expect(result.locator(`[data-testid=free-item][data-rule="${key}"]`)).toBeVisible();
  }
  // Nothing saved besides the analytics event.
  expect(await db.analyticsEvent.count({ where: { name: "free_checklist_generated" } })).toBeGreaterThan(0);

  const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("free-download").click()]);
  expect(download.suggestedFilename()).toBe("checklist.pdf");

  const email = `free.${Date.now()}@example.test`;
  await page.getByTestId("free-email").fill(email);
  await page.getByTestId("free-consent").check();
  await page.getByTestId("free-send").click();
  await expect.poll(async () => (await mailpitMessages(request, email)).length).toBe(1);
  const [msg] = await mailpitMessages(request, email);
  expect((await attachmentsOf(request, msg!.ID)).map((a) => a.ContentType)).toContain("application/pdf");
});

test("booking: guest books in local time, gets .ics, reschedules and cancels; agent sees it", async ({ page, request, browser }) => {
  const email = `guest.${Date.now()}@example.test`;
  await page.goto("/en/book");
  await expect(page.getByTestId("slot-tz")).toContainText("time zone");
  await page.getByTestId("slot-option").first().click();
  await page.getByTestId("book-name").fill("Maria Guest");
  await page.getByTestId("book-email").fill(email);
  await page.getByTestId("book-track").selectOption("A");
  await page.getByTestId("book-consent").check();
  await page.getByTestId("book-submit").click();
  await expect(page).toHaveURL(/\/en\/book\/manage\/[A-Za-z0-9_-]+\?new=1/);
  await expect(page.getByTestId("booking-card")).toHaveAttribute("data-status", "CONFIRMED");

  const booking = await db.booking.findFirstOrThrow({ where: { guestEmail: email }, include: { slot: true } });
  expect(await db.analyticsEvent.count({ where: { name: "call_booked" } })).toBeGreaterThan(0);
  expect(await db.notification.count({ where: { userId: booking.slot.agentId, kind: "CALL_BOOKED" } })).toBeGreaterThan(0);

  // Confirmation in Mailpit with the calendar file.
  await expect.poll(async () => (await mailpitMessages(request, email)).length).toBe(1);
  const [first] = await mailpitMessages(request, email);
  const att = await attachmentsOf(request, first!.ID);
  expect(att.some((a) => a.FileName === "call.ics" && a.ContentType.startsWith("text/calendar"))).toBe(true);
  const ics = await (await request.get(`http://localhost:8025/api/v1/message/${first!.ID}/part/${att.find((a) => a.FileName === "call.ics")!.PartID}`)).text();
  expect(ics).toContain("BEGIN:VEVENT");
  expect(ics).toContain(`DTSTART:${booking.slot.startsAt.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")}`);

  // Reschedule to another free slot: same booking, new time, second email.
  await page.getByTestId("reschedule").click();
  await page.getByTestId("slot-option").nth(1).click();
  await page.getByTestId("reschedule-confirm").click();
  await expect.poll(async () => (await db.booking.findUniqueOrThrow({ where: { id: booking.id } })).slotId).not.toBe(booking.slotId);
  await expect.poll(async () => (await mailpitMessages(request, email)).length).toBe(2);

  // The agent sees it on the Calls page.
  const moved = await db.booking.findUniqueOrThrow({ where: { id: booking.id }, include: { slot: { include: { agent: true } } } });
  const agent = await (await browser.newContext()).newPage();
  await signIn(agent, moved.slot.agent.email!, "en");
  await agent.goto("/en/office/calls");
  await expect(agent.getByTestId("call-row").filter({ hasText: email })).toBeVisible();

  // Cancel.
  await page.getByTestId("cancel-booking").click();
  await expect(page.getByTestId("booking-card")).toHaveAttribute("data-status", "CANCELLED");
  await expect.poll(async () => (await mailpitMessages(request, email)).length).toBe(3);
});

test("guides, stories, legal pages, cookie consent", async ({ page }) => {
  await page.goto("/en/guides");
  await expect(page.getByTestId("guide-card")).toHaveCount(6);
  await page.getByTestId("guide-track").selectOption("B");
  await page.getByRole("button", { name: "Show guides" }).click();
  await expect(page.getByTestId("guide-card")).toHaveCount(1);
  await page.goto("/en/guides?citizenship=UA");
  await expect(page.locator('[data-testid=guide-card][data-slug="apostille-russian-documents"]')).toHaveCount(0);
  await expect(page.locator('[data-testid=guide-card][data-slug="studying-with-displaced-person-card"]')).toBeVisible();
  await page.goto("/ru/guides?q=Erasmus");
  await expect(page.getByTestId("guide-card")).toHaveCount(1);
  await page.goto("/en/guides/uni-wien-deadlines");
  await expect(page.getByTestId("guide-draft")).toBeVisible();
  await expect(page.getByTestId("guide-sources")).toContainText("studieren.univie.ac.at");
  await expect(page.getByTestId("guide-last-checked")).toBeVisible();

  // No real stories yet: the seeded one is a labelled dev sample, hidden in production builds
  // unless SHOW_DEV_SAMPLES=1. Either way nothing unlabelled appears.
  await page.goto("/en/stories");
  const stories = page.getByTestId("story");
  if (await stories.count()) {
    await expect(stories).toHaveCount(1);
    await expect(stories).toHaveAttribute("data-dev-sample", "1");
    await expect(stories).toContainText("[DEV SAMPLE]");
  } else {
    await expect(page.getByText("Stories from our first students will appear here.")).toBeVisible();
  }

  for (const p of ["imprint", "privacy", "terms"]) {
    await page.goto(`/de/${p}`);
    await expect(page.getByTestId("legal-draft")).toBeVisible();
  }

  // Cookie banner: no page views before consent; one after opting in.
  await page.context().clearCookies();
  const before = await db.analyticsEvent.count({ where: { name: "page_view" } });
  await page.goto("/en");
  await expect(page.getByTestId("cookie-banner")).toBeVisible();
  await page.goto("/en/pricing");
  expect(await db.analyticsEvent.count({ where: { name: "page_view" } })).toBe(before);
  await page.getByTestId("cookie-accept").click();
  await expect(page.getByTestId("cookie-banner")).toHaveCount(0);
  await page.getByTestId("home-quiz").or(page.getByRole("link", { name: "Programs" }).first()).first().click();
  await expect.poll(() => db.analyticsEvent.count({ where: { name: "page_view", anonId: { not: null } } })).toBeGreaterThan(0);
  await page.getByTestId("cookie-settings").click();
  await expect(page.getByTestId("cookie-banner")).toBeVisible();
});
