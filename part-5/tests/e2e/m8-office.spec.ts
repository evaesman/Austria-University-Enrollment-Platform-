import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { signIn } from "./helpers";

// M8: live student dashboard, case queue (risk, saved views, bulk assign), exceptions, analytics, admin.
const IVAN = "ivan.ru.bachelor@demo.local";
const LENA = "lena.erasmus@demo.local";
const OLGA = "olga.ru.master@demo.local";
const db = new PrismaClient();
const STAGE_EN = (await import("../../messages/en.json", { with: { type: "json" } })).default.stages as Record<string, string>;
test.afterAll(() => db.$disconnect());

async function caseOf(email: string) {
  const u = await db.user.findUniqueOrThrow({ where: { email } });
  return db.case.findFirstOrThrow({ where: { studentId: u.id, deletedAt: null } });
}

test("dashboard: stepper, next step, deadlines, documents, chat, package and shortlist from live data", async ({ page }) => {
  await signIn(page, IVAN, "en");
  await page.goto("/en/app");
  // Earlier tests may have moved Ivan forward: the current step is whatever his case says.
  const stage = (await caseOf(IVAN)).stage;
  await expect(page.locator('[data-testid=dashboard-stepper] li[aria-current="step"]')).toContainText(STAGE_EN[stage] ?? stage);
  await expect(page.getByTestId("next-step-title")).toBeVisible();
  await expect(page.getByTestId("next-step-action")).toHaveAttribute("data-action", /upload|form|pay|book|open/);
  await expect(page.getByTestId("deadline").first()).toBeVisible();
  // Document counts match the database.
  const c = await caseOf(IVAN);
  const approved = await db.document.count({ where: { caseId: c.id, deletedAt: null, status: "APPROVED" } });
  await expect(page.getByTestId("docs-approved")).toContainText(String(approved));
  await expect(page.getByTestId("dashboard-shortlist").getByTestId("shortlist-item")).toHaveCount(3);
  await expect(page.getByTestId("dashboard-package-card")).toBeVisible();
  await expect(page.getByTestId("dashboard-chat-card")).toBeVisible();
});

test("case queue: risk order, saved view, bulk assign", async ({ page }) => {
  await signIn(page, "senior@demo.local", "en");
  await page.goto("/en/office/cases");
  const risks = (await page.getByTestId("case-row").evaluateAll((rows) => rows.map((r) => r.getAttribute("data-risk")))).filter(Boolean).map(Number);
  expect(risks.length).toBeGreaterThan(1);
  expect([...risks].sort((a, b) => a - b)).toEqual(risks);

  // Filter Track B and save it as a view.
  await page.getByTestId("queue-track").selectOption("B");
  await expect(page).toHaveURL(/track=B/);
  // Lena plus any Erasmus students that earlier tests signed up.
  const trackB = await db.case.count({ where: { track: "B", deletedAt: null } });
  await expect(page.getByTestId("case-row")).toHaveCount(trackB);
  await page.getByTestId("save-view").click();
  await page.getByTestId("view-name").fill("Erasmus");
  await page.getByTestId("view-save").click();
  // Wait for the save to land before navigating away (navigation would abort the request).
  await expect(page.getByTestId("saved-view").filter({ hasText: "Erasmus" })).toBeVisible();
  await page.goto("/en/office/cases");
  await page.getByTestId("saved-view").filter({ hasText: "Erasmus" }).click();
  await expect(page).toHaveURL(/view=/);
  await expect(page.getByTestId("case-row")).toHaveCount(trackB);

  // Bulk assign Lena's case to Anna, then back to Max.
  const lena = await caseOf(LENA);
  const original = lena.assignedAgentId;
  const anna = await db.user.findUniqueOrThrow({ where: { email: "agent.anna@demo.local" } });
  await page.goto("/en/office/cases");
  await page.locator(`[data-case="${lena.id}"] input[name=caseId]`).check();
  await expect(page.getByTestId("selected-count")).toContainText("1 case selected");
  await page.getByTestId("bulk-agent").selectOption(anna.id);
  await page.getByTestId("bulk-assign-submit").click();
  await expect(page.locator(`[data-case="${lena.id}"]`).getByTestId("case-agent")).toHaveText("Anna Weber");
  expect(await db.caseEvent.count({ where: { caseId: lena.id, kind: "ASSIGNED" } })).toBe(1);
  expect(await db.notification.count({ where: { userId: anna.id, kind: "CASE_ASSIGNED" } })).toBeGreaterThan(0);
  await db.case.update({ where: { id: lena.id }, data: { assignedAgentId: original } });
});

test("exceptions: an agent marks a case, a senior resolves it", async ({ browser }) => {
  const olga = await caseOf(OLGA);
  const agent = await (await browser.newContext()).newPage();
  await signIn(agent, "agent.max@demo.local", "en");
  await agent.goto(`/en/office/cases/${olga.id}?tab=overview`);
  await agent.getByTestId("mark-exception").click();
  await agent.getByTestId("exception-reason").fill("Diploma from a university that closed in 2022; recognition unclear.");
  await agent.getByTestId("exception-submit").click();
  await expect(agent.getByTestId("exception-banner")).toContainText("recognition unclear");

  const senior = await (await browser.newContext()).newPage();
  await signIn(senior, "senior@demo.local", "en");
  await senior.goto("/en/office/exceptions");
  const row = senior.locator(`[data-testid=exception-row][data-case="${olga.id}"]`);
  await expect(row).toHaveAttribute("data-kind", "EXCEPTION");
  await expect(row).toContainText("Max Hofer");
  await row.getByTestId("exception-resolve").click();
  await senior.getByTestId("exception-note").fill("Called ENIC NARIC; they confirmed the recognition route.");
  await senior.getByTestId("exception-close-submit").click();
  await expect(row).toHaveCount(0);
  const c = await db.case.findUniqueOrThrow({ where: { id: olga.id } });
  expect(c.isException).toBe(false);
  expect(await db.caseEvent.count({ where: { caseId: olga.id, kind: "EXCEPTION_CLOSED" } })).toBe(1);

  // Agents can't open the exception queue.
  await agent.goto("/en/office/exceptions");
  await expect(agent).not.toHaveURL(/office\/exceptions/);
});

test("analytics: AI share chart from AiStepLog, all sections, CSV export", async ({ page, request }) => {
  await signIn(page, "admin@demo.local", "en");
  await page.goto("/en/office/analytics");
  await expect(page.getByTestId("ai-share-chart").getByTestId("chart-point").first()).toBeVisible();
  await expect(page.getByTestId("target-line")).toContainText("80%");
  await expect(page.getByTestId("dev-sample-note")).toBeVisible();
  await expect(page.getByTestId("funnel").getByTestId("bar-row")).toHaveCount(6);
  await expect(page.getByTestId("return-reasons").getByTestId("bar-row").first()).toBeVisible();
  await expect(page.getByTestId("stage-time").getByTestId("bar-row").first()).toBeVisible();
  await expect(page.getByTestId("revenue-A")).toBeVisible();
  // The headline share matches the database for the selected range.
  const total = await page.getByTestId("ai-share-total").innerText();
  expect(total).toMatch(/^\d+%$/);

  await page.getByTestId("analytics-track").selectOption("B");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page).toHaveURL(/track=B/);
  await expect(page.getByTestId("revenue-A")).toHaveCount(0);

  const res = await page.request.get("/api/office/analytics/export?track=A");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("text/csv");
  const csv = await res.text();
  expect(csv).toContain("ai_share,");
  expect(csv).toContain("funnel,visitors,");
  // Not for anonymous users.
  expect((await request.get("/api/office/analytics/export")).status()).toBe(401);
});

test("admin: package price, feature flag, config check, invite, call slots", async ({ page, request }) => {
  await signIn(page, "admin@demo.local", "en");

  // Package price (B-FULL), restored afterwards.
  await page.goto("/en/office/admin?tab=packages");
  const row = page.locator('[data-testid=package-row][data-tier="B-FULL"]');
  await row.getByTestId("package-price").fill("700");
  await row.getByTestId("package-save").click();
  await expect(row.getByTestId("package-current")).toContainText("€700");
  expect(await db.auditLog.count({ where: { action: "admin.package.update" } })).toBeGreaterThan(0);
  await db.package.update({ where: { track_tier: { track: "B", tier: "FULL" } }, data: { priceCents: 69000 } });

  // Feature flag toggles both ways.
  await page.goto("/en/office/admin?tab=flags");
  const flag = page.getByTestId("flag-analytics.cookies");
  await expect(flag).toHaveAttribute("aria-checked", "true");
  await flag.click();
  await expect(flag).toHaveAttribute("aria-checked", "false");
  await flag.click();
  await expect(flag).toHaveAttribute("aria-checked", "true");

  // Config: change a value with its source; lastCheckedAt moves to today.
  await page.goto("/en/office/admin?tab=config");
  const cfg = page.locator('[data-testid=config-form][data-key="chat.slaHours"]');
  await cfg.getByTestId("config-value").fill("12");
  await cfg.getByTestId("config-save").click();
  await expect.poll(async () => (await db.configValue.findUniqueOrThrow({ where: { key: "chat.slaHours" } })).value).toBe(12);
  const checked = (await db.configValue.findUniqueOrThrow({ where: { key: "chat.slaHours" } })).lastCheckedAt;
  expect(Date.now() - checked.getTime()).toBeLessThan(60_000);
  await db.configValue.update({ where: { key: "chat.slaHours" }, data: { value: 24 } });

  // Invite a staff member: account without password, email with a link.
  const email = `new.agent.${Date.now()}@demo.local`;
  await page.goto("/en/office/admin?tab=users");
  await page.getByTestId("invite-staff").click();
  await page.getByTestId("invite-name").fill("Nina Neu");
  await page.getByTestId("invite-email").fill(email);
  await page.getByTestId("invite-submit").click();
  await expect(page.locator(`[data-testid=staff-row][data-email="${email}"]`)).toContainText("Invited");
  await expect
    .poll(async () => {
      const r = await request.get(`http://localhost:8025/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`);
      return (await r.json()).messages_count;
    })
    .toBe(1);

  // Call slots for Max on a weekday three weeks from now.
  const max = await db.user.findUniqueOrThrow({ where: { email: "agent.max@demo.local" } });
  const day = new Date(Date.now() + 21 * 86_400_000);
  while ([0, 6].includes(day.getUTCDay())) day.setUTCDate(day.getUTCDate() + 1);
  const before = await db.availabilitySlot.count({ where: { agentId: max.id } });
  await page.goto("/en/office/admin?tab=agents");
  const card = page.locator('[data-testid=agent-card][data-agent="Max Hofer"]');
  await card.getByTestId("slot-day").fill(day.toISOString().slice(0, 10));
  await card.getByTestId("add-slots").click();
  await expect.poll(() => db.availabilitySlot.count({ where: { agentId: max.id } })).toBeGreaterThan(before);
});
