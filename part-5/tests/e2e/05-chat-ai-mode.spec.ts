import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { signIn } from "./helpers";

// e2e 5: a senior agent switches the case to AI_AUTONOMOUS; the student asks "What's my next step?"
// and the (mock) AI answers with the right checklist item; a question about appealing a refusal is
// not answered on substance: it escalates and shows referral links.

const IVAN = "ivan.ru.bachelor@demo.local";
const SOPHIE = "senior@demo.local";
const db = new PrismaClient();

test.afterAll(() => db.$disconnect());

test("chat: AI autonomous mode answers, escalates sensitive questions", async ({ browser }) => {
  test.setTimeout(120_000);
  const ivan = await db.user.findUniqueOrThrow({ where: { email: IVAN } });
  const c = await db.case.findFirstOrThrow({ where: { studentId: ivan.id, deletedAt: null } });
  const next = await db.checklistItem.findFirstOrThrow({
    where: { caseId: c.id, deletedAt: null, status: { in: ["TODO", "IN_PROGRESS", "BLOCKED"] } },
    orderBy: [{ order: "asc" }, { createdAt: "asc" }],
  });
  const nextTitle = (next.title as Record<string, string>).en;
  const logsBefore = await db.aiStepLog.count({ where: { caseId: c.id, step: "CHAT_REPLY" } });

  const studentCtx = await browser.newContext();
  const seniorCtx = await browser.newContext();
  const student = await studentCtx.newPage();
  const senior = await seniorCtx.newPage();

  await signIn(student, IVAN, "en");
  await student.goto("/en/app/chat");
  await expect(student.getByTestId("mode-label")).toHaveAttribute("data-mode", "HUMAN");
  await expect(student.getByTestId("talk-to-person")).toHaveCount(0);

  // 1. Senior agent switches the case to AI_AUTONOMOUS; the student's label changes immediately.
  await signIn(senior, SOPHIE, "en");
  await senior.goto(`/en/office/cases/${c.id}?tab=chat`);
  await senior.getByTestId("mode-select").selectOption("AI_AUTONOMOUS");
  await expect(senior.getByTestId("mode-label")).toHaveAttribute("data-mode", "AI_AUTONOMOUS");
  await expect(student.getByTestId("mode-label")).toHaveAttribute("data-mode", "AI_AUTONOMOUS", { timeout: 2_500 });
  await expect(student.getByTestId("mode-label")).toContainText("AI assistant");
  await expect(student.getByTestId("system-message").filter({ hasText: "AI assistant answers first" })).toBeVisible();
  await expect(student.getByTestId("talk-to-person")).toBeVisible();

  // 2. "What's my next step?" → AI reply naming the first open checklist item, with the AI badge and its source.
  await student.getByTestId("quick-chips").getByRole("button", { name: "What's my next step?" }).click();
  const aiMsg = student.locator("[data-testid=chat-message][data-sender=AI]");
  await expect(aiMsg).toHaveCount(1, { timeout: 10_000 });
  await expect(aiMsg).toContainText(nextTitle);
  await expect(aiMsg.getByTestId("ai-badge")).toBeVisible();
  await expect(aiMsg.getByTestId("message-sources")).toContainText(nextTitle);

  // 3. A question about appealing a refusal: no answer on substance, escalation + referral links.
  await student.getByTestId("chat-input").fill("My residence permit was refused. Can I appeal?");
  await student.getByTestId("chat-input").press("Enter");
  const escalation = student.locator("[data-testid=system-message][data-key=sensitiveEscalation]");
  await expect(escalation).toBeVisible({ timeout: 10_000 });
  const links = escalation.getByTestId("referral-links").getByRole("link");
  await expect(links).toHaveCount(3);
  await expect(links.first()).toHaveAttribute("href", /^https:\/\//);
  await expect(aiMsg).toHaveCount(1); // still only the first AI answer
  await expect(student.getByTestId("talk-to-person")).toHaveCount(0);
  await expect(student.getByTestId("escalated-note")).toBeVisible();

  // 4. Logged in AiStepLog: one answered, one escalated by the guardrail; referrals recorded.
  await expect
    .poll(async () => db.aiStepLog.findMany({ where: { caseId: c.id, step: "CHAT_REPLY" }, orderBy: { createdAt: "asc" }, skip: logsBefore }))
    .toEqual(expect.arrayContaining([expect.objectContaining({ outcome: "ACCEPTED_AS_IS", provider: "mock" }), expect.objectContaining({ outcome: "ESCALATED", provider: "guardrail" })]));
  expect(await db.referral.count({ where: { caseId: c.id } })).toBeGreaterThanOrEqual(3);

  // 5. The conversation is at the top of the inbox, marked as waiting for a person.
  await senior.goto("/en/office/chat");
  const first = senior.getByTestId("inbox-row").first();
  await expect(first).toHaveAttribute("data-case", c.id);
  await expect(first).toHaveAttribute("data-escalated", "true");

  await studentCtx.close();
  await seniorCtx.close();
});
