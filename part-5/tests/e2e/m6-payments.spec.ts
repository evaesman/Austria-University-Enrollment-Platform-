import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { signIn } from "./helpers";

// M6: pricing page, Part 2 trigger on stage change, upgrade (pays the difference), refund by a senior agent.
const OLGA = "olga.ru.master@demo.local"; // Track A, FULL, Part 1 paid, stage APPLIED
const OKSANA = "oksana.ua.displaced@demo.local"; // Track A, STARTER, Part 1 paid
const db = new PrismaClient();
test.afterAll(() => db.$disconnect());

async function caseOf(email: string) {
  const u = await db.user.findUniqueOrThrow({ where: { email } });
  return db.case.findFirstOrThrow({ where: { studentId: u.id, deletedAt: null }, include: { assignedAgent: { select: { email: true } } } });
}

test("pricing: tiers per track from the database, CTA preselects the package", async ({ page }) => {
  await page.goto("/en/pricing");
  await expect(page.getByTestId("pricing-tier")).toHaveCount(3);
  await expect(page.locator('[data-testid="pricing-tier"][data-tier="GUIDED"]')).toContainText("€1,290");
  await page.goto("/en/pricing?track=B");
  await expect(page.locator('[data-testid="pricing-tier"][data-tier="STARTER"]')).toContainText("€190");
  await page.locator('[data-testid="pricing-tier"][data-tier="FULL"]').getByTestId("pricing-cta").click();
  await expect(page).toHaveURL(/sign-up\?track=B&package=B-FULL/);
});

test("Part 2 becomes due when the agent moves the case to Admitted", async ({ browser }) => {
  const c = await caseOf(OLGA);
  const agent = await (await browser.newContext()).newPage();
  await signIn(agent, c.assignedAgent!.email, "en");
  await agent.goto(`/en/office/cases/${c.id}?tab=overview`);
  await agent.getByTestId("stage-select").selectOption("ADMITTED");
  await agent.getByTestId("stage-save").click();
  await expect.poll(async () => (await db.case.findUniqueOrThrow({ where: { id: c.id } })).stage).toBe("ADMITTED");

  const student = await (await browser.newContext()).newPage();
  await signIn(student, OLGA, "en");
  await student.goto("/en/app/billing");
  await expect(student.locator('[data-testid="payment-row"][data-kind="PART_2"]')).toHaveAttribute("data-status", "DUE");
  expect(await db.notification.count({ where: { userId: c.studentId, kind: "part2Due" } })).toBe(1);
  // Paying Part 2 completes the order.
  await student.locator('[data-testid="payment-row"][data-kind="PART_2"]').getByTestId("pay-button").click();
  await expect(student.getByTestId("payment-result")).toHaveAttribute("data-paid", "true");
  expect((await db.order.findUniqueOrThrow({ where: { caseId: c.id } })).status).toBe("COMPLETED");
});

test("upgrade pays the difference; a senior agent refunds it with a credit note", async ({ browser }) => {
  const c = await caseOf(OKSANA);
  const student = await (await browser.newContext()).newPage();
  await signIn(student, OKSANA, "en");
  await student.goto("/en/app/billing");
  await expect(student.getByTestId("package-card")).toContainText("Starter");
  await student.getByTestId("upgrades").getByTestId("upgrade-button").first().click(); // Guided: €1,290 − €490
  await expect(student.getByTestId("payment-result")).toHaveAttribute("data-paid", "true");
  await student.goto("/en/app/billing");
  await expect(student.getByTestId("package-card")).toContainText("Guided");
  const addon = await db.payment.findFirstOrThrow({ where: { order: { caseId: c.id }, kind: "ADDON" } });
  expect(addon.amountCents).toBe(80000);
  expect(addon.status).toBe("PAID");

  const senior = await (await browser.newContext()).newPage();
  await signIn(senior, "senior@demo.local", "en");
  await senior.goto(`/en/office/cases/${c.id}?tab=payments`);
  await senior.getByTestId("refund-form").locator("select").selectOption(addon.id);
  await senior.getByTestId("refund-amount").fill("800");
  await senior.getByTestId("refund-reason").fill("Changed mind within 14 days");
  await senior.getByTestId("refund-submit").click();
  await expect(senior.locator('[data-testid="office-payment-row"][data-kind="REFUND"]')).toBeVisible();
  expect((await db.payment.findUniqueOrThrow({ where: { id: addon.id } })).status).toBe("REFUNDED");
  const credit = await db.invoice.findFirstOrThrow({ where: { payment: { kind: "REFUND", order: { caseId: c.id } } } });
  expect(credit.amountCents).toBe(-80000);

  // An agent (not senior) sees no refund form.
  const agent = await (await browser.newContext()).newPage();
  await signIn(agent, c.assignedAgent!.email, "en");
  await agent.goto(`/en/office/cases/${c.id}?tab=payments`);
  await expect(agent.getByTestId("office-payments")).toBeVisible();
  await expect(agent.getByTestId("refund-form")).toHaveCount(0);
});

test("invoices: another student can't download them", async ({ browser, request }) => {
  const c = await caseOf(OLGA);
  const inv = await db.invoice.findFirstOrThrow({ where: { order: { caseId: c.id } } });
  expect((await request.get(`/api/invoices/${inv.id}`)).status()).toBe(401);
  const other = await (await browser.newContext()).newPage();
  await signIn(other, OKSANA, "en");
  const r = await other.request.get(`/api/invoices/${inv.id}`);
  expect(r.status()).toBe(404);
  const own = await (await browser.newContext()).newPage();
  await signIn(own, OLGA, "en");
  const ok = await own.request.get(`/api/invoices/${inv.id}`);
  expect(ok.status()).toBe(200);
  expect(ok.headers()["content-type"]).toBe("application/pdf");
});
