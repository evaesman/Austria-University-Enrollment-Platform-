import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { signIn } from "./helpers";

// M5: forms go Draft → review → Approved → "I've submitted it" → the case stage moves;
// requests with call booking and a staff reply; Telegram connect (dev provider); deadline reminders via the cron route.

const OLGA = "olga.ru.master@demo.local";
const IVAN = "ivan.ru.bachelor@demo.local"; // stage DOCUMENTS in the seed
const db = new PrismaClient();
test.afterAll(() => db.$disconnect());

async function caseOf(email: string) {
  const u = await db.user.findUniqueOrThrow({ where: { email } });
  const c = await db.case.findFirstOrThrow({ where: { studentId: u.id, deletedAt: null }, include: { assignedAgent: { select: { email: true } } } });
  return { user: u, c, agentEmail: c.assignedAgent!.email };
}

test("forms: pre-filled draft → review → approve → submitted moves the stage", async ({ browser }) => {
  test.setTimeout(120_000);
  const { c, agentEmail } = await caseOf(IVAN);
  expect(c.stage).toBe("DOCUMENTS");
  const student = await (await browser.newContext()).newPage();
  const agent = await (await browser.newContext()).newPage();

  await signIn(student, IVAN);
  await student.goto("/en/app/applications");
  const card = student.locator('[data-testid="form-card"][data-kind="UNI_APPLICATION"]');
  await expect(card).toHaveAttribute("data-status", "DRAFT");
  await card.getByRole("link").click();
  await expect(student.getByTestId("form-editor")).toBeVisible();
  // Pre-filled from the profile and the case.
  await expect(student.locator("#f-email")).toHaveValue(IVAN);
  await expect(student.locator("#f-email")).toHaveAttribute("data-prefilled", "true");
  await expect(student.locator("#f-university")).not.toHaveValue("");

  // Sending with a required field empty is refused and the field is marked.
  await student.locator("#f-homeAddress").fill("");
  await student.getByTestId("form-submit").click();
  await expect(student.locator("#f-homeAddress")).toHaveAttribute("aria-invalid", "true");

  for (const id of ["surname", "givenNames", "dateOfBirth", "citizenship", "program", "semester", "educationLevel"]) {
    const el = student.locator(`#f-${id}`);
    if (!(await el.inputValue())) {
      if (id === "educationLevel") await el.selectOption("BACHELOR");
      else if (id === "dateOfBirth") await el.fill("2001-04-12");
      else await el.fill(id === "citizenship" ? "RU" : "Test");
    }
  }
  await student.locator("#f-homeAddress").fill("ul. Lenina 1, Kazan");
  await student.getByTestId("form-submit").click();
  await expect(student.getByTestId("form-submit")).toHaveCount(0); // locked while in review
  await student.goto("/en/app/applications");
  await expect(card).toHaveAttribute("data-status", "READY_FOR_REVIEW");

  // The agent sees the pre-fill diff and approves.
  await signIn(agent, agentEmail);
  await agent.goto(`/en/office/cases/${c.id}?tab=forms`);
  const office = agent.getByTestId("office-form");
  await expect(office).toHaveAttribute("data-kind", "UNI_APPLICATION");
  await expect(office.locator('[data-field="homeAddress"]')).toContainText("ul. Lenina 1, Kazan");
  await agent.getByTestId("form-approve").click();
  await expect(office).toHaveAttribute("data-status", "APPROVED");

  // The student follows the guide and marks it submitted; the stage moves to APPLIED.
  await student.goto("/en/app/applications/UNI_APPLICATION");
  await expect(student.getByTestId("form-summary")).toContainText("ul. Lenina 1, Kazan");
  await expect(student.getByTestId("submission-guide")).toBeVisible();
  await student.getByTestId("form-mark-submitted").click();
  await student.getByTestId("form-mark-submitted-confirm").click();
  await expect(student.getByTestId("form-submitted-at")).toBeVisible();
  await expect.poll(async () => (await db.case.findUniqueOrThrow({ where: { id: c.id } })).stage).toBe("APPLIED");
  const ev = await db.caseEvent.findFirst({ where: { caseId: c.id, kind: "STAGE_CHANGED" }, orderBy: { createdAt: "desc" } });
  expect(ev).not.toBeNull();
});

test("requests: book a call, agent replies and resolves", async ({ browser }) => {
  test.setTimeout(90_000);
  const { c, agentEmail } = await caseOf(OLGA);
  const student = await (await browser.newContext()).newPage();
  const agent = await (await browser.newContext()).newPage();

  await signIn(student, OLGA);
  await student.goto("/en/app/requests");
  await student.getByTestId("request-type").selectOption("BOOK_CALL");
  await student.getByTestId("slot-picker").getByRole("button").first().click();
  await student.getByTestId("request-body").fill("Can we go through the permit documents?");
  await student.getByTestId("request-submit").click();
  await expect(student).toHaveURL(/\/app\/requests\/\w+/);
  await expect(student.getByTestId("request-thread")).toContainText("Call booked");
  const ticket = await db.requestTicket.findFirstOrThrow({ where: { caseId: c.id, type: "BOOK_CALL" }, orderBy: { createdAt: "desc" } });
  expect(await db.booking.count({ where: { userId: c.studentId } })).toBeGreaterThan(0);

  await signIn(agent, agentEmail);
  await agent.goto(`/en/office/cases/${c.id}?tab=requests&req=${ticket.id}`);
  await expect(agent.getByTestId("office-request")).toHaveAttribute("data-status", "OPEN");
  await agent.getByTestId("request-reply-body").fill("Sure, see you then. Please bring your bank statement.");
  await agent.getByTestId("request-status").selectOption("RESOLVED");
  await agent.getByTestId("request-reply-send").click();
  await expect(agent.getByTestId("office-request")).toHaveAttribute("data-status", "RESOLVED");

  await student.reload();
  await expect(student.getByTestId("request-thread")).toContainText("bring your bank statement");
  await student.goto("/en/app/requests");
  await expect(student.locator('[data-testid="request-row"][data-type="BOOK_CALL"]').first()).toContainText("Resolved");
});

test("telegram: connect with the dev provider and disconnect", async ({ page }) => {
  const { user } = await caseOf(OLGA);
  await signIn(page, OLGA);
  await page.goto("/en/app/profile");
  await page.getByTestId("telegram-connect").click();
  await expect(page.getByTestId("telegram-code")).toContainText("/start ");
  await page.getByTestId("telegram-dev-confirm").click();
  await expect(page.getByTestId("telegram-connected")).toBeVisible();
  expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).telegramChatId).toBe(`dev-${user.id}`);
  await page.getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByTestId("telegram-connect")).toBeVisible();
});

test("reminders: the cron route sends a due deadline reminder once", async ({ request }) => {
  const { c } = await caseOf(OLGA);
  expect((await request.post("/api/cron/reminders")).status()).toBe(401);
  // A deadline whose target date (dueAt − buffer) is 3 days away; its 3-day reminder fell due a minute ago.
  const dueAt = new Date(Date.now() + (14 + 3) * 86_400_000 - 60_000);
  const d = await db.deadline.create({ data: { caseId: c.id, title: { en: "E2E reminder deadline" }, dueAt, bufferDays: 14, source: "AGENT" } });
  await db.reminder.create({ data: { deadlineId: d.id, channel: "EMAIL", daysBefore: 3, sendAt: new Date(dueAt.getTime() - 17 * 86_400_000) } });
  const auth = { headers: { authorization: `Bearer ${process.env.CRON_SECRET ?? "dev-cron-secret"}` } };
  const r = await request.post("/api/cron/reminders", auth);
  expect(r.ok()).toBe(true);
  const n = await db.notification.findMany({ where: { userId: c.studentId, kind: "deadlineReminder" } });
  expect(n.some((x) => JSON.stringify(x.title).includes("E2E reminder deadline"))).toBe(true);
  // The 1-day slot was scheduled (14 and 7 are already past); running again sends nothing new.
  expect((await db.reminder.findMany({ where: { deadlineId: d.id } })).map((r) => r.daysBefore).sort()).toEqual([1, 3]);
  await request.post("/api/cron/reminders", auth);
  expect(await db.notification.count({ where: { userId: c.studentId, kind: "deadlineReminder" } })).toBe(n.length);
});
