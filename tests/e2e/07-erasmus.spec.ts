import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { signIn } from "./helpers";

const db = new PrismaClient();
test.afterAll(() => db.$disconnect());

// e2e 7: Track B end to end. Sign-up → wizard → the dashboard stepper shows the Erasmus stages and the
// Mobility Online deadline is listed. Then the agent nominates the student (Part 2 falls due) and a
// signed learning agreement moves the case to the Learning agreement stage.
test("Erasmus student: stepper shows Erasmus stages, Mobility Online deadline, nomination and learning agreement", async ({ browser }) => {
  test.setTimeout(150_000);
  const email = `mariia.${Date.now()}@example.test`;
  const student = await (await browser.newContext()).newPage();

  await student.goto("/en/sign-up?track=B");
  await student.locator("#name").fill("Mariia Bondarenko");
  await student.locator("#email").fill(email);
  await student.locator("#password").fill("Sup3rSecret!pw");
  await student.getByTestId("signup-accept").check();
  await student.getByTestId("signup-submit").click();
  await expect(student).toHaveURL(/\/en\/app\/profile\?onboarding=1/);

  // Step 1: about you
  await student.getByTestId("citizenship-UA").check();
  await student.locator("#dateOfBirth").fill("2004-03-10");
  await student.locator("#currentCountry").selectOption("AT");
  await student.getByTestId("wizard-next").click();
  // Step 2: education, at Uni Wien
  await student.locator("#educationLevel").selectOption("SCHOOL_11Y");
  await student.locator("#yearsOfUniversityStudy").fill("2");
  await student.locator("#homeUniversityId").selectOption({ label: "Universität Wien" });
  await student.locator("#programAtHome").fill("BA Publizistik");
  await student.locator("#ectsCompleted").fill("90");
  await student.getByTestId("wizard-next").click();
  // Step 3: languages
  await student.locator("#germanLevel").selectOption("B2");
  await student.locator("#englishLevel").selectOption("C1");
  await student.getByTestId("wizard-next").click();
  // Step 4: target, KU Leuven
  await student.locator("#targetErasmusPartnerId").selectOption({ label: "KU Leuven (BE)" });
  await student.getByTestId("wizard-next").click();
  await student.getByTestId("wizard-finish").click();

  await expect(student).toHaveURL(/\/en\/app\/checklist/);
  for (const key of ["B.mobility_online", "B.cv", "B.motivation", "B.learning_agreement"]) {
    await expect(student.locator(`[data-testid=checklist-item][data-rule="${key}"]`)).toBeVisible();
  }
  // No Track A items for an Erasmus student.
  await expect(student.locator('[data-testid=checklist-item][data-rule^="A."]')).toHaveCount(0);

  // Dashboard: Erasmus stages in the stepper, the Mobility Online deadline in the list.
  await student.goto("/en/app");
  const stepper = student.getByTestId("dashboard-stepper");
  await expect(stepper.locator("li")).toHaveText(["1Documents", "2Nominated", "3Accepted by host", "4Learning agreement", "5Departed", "6Closed"]);
  await expect(stepper.locator('li[aria-current="step"]')).toContainText("Documents");
  await expect(stepper).not.toContainText("Residence permit");
  await expect(student.getByTestId("deadline").filter({ hasText: "Apply in Mobility Online" })).toBeVisible();

  // The agent nominates the student; Part 2 falls due.
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  const anyAgent = await db.user.findUniqueOrThrow({ where: { email: "agent.max@demo.local" } });
  const c = await db.case.update({
    where: { id: (await db.case.findFirstOrThrow({ where: { studentId: user.id } })).id },
    data: { assignedAgentId: anyAgent.id },
  });
  const agent = await (await browser.newContext()).newPage();
  await signIn(agent, anyAgent.email);
  await agent.goto(`/en/office/cases/${c.id}?tab=overview`);
  await agent.getByTestId("stage-select").selectOption("NOMINATED");
  await agent.getByTestId("stage-save").click();
  await expect.poll(async () => (await db.case.findUniqueOrThrow({ where: { id: c.id } })).stage).toBe("NOMINATED");
  await student.reload();
  await expect(stepper.locator('li[aria-current="step"]')).toContainText("Nominated");

  // Learning agreement: pre-filled draft → review → approve → signed moves the stage.
  await student.goto("/en/app/applications");
  const card = student.locator('[data-testid="form-card"][data-kind="LEARNING_AGREEMENT"]');
  await card.getByRole("link").click();
  await expect(student.getByTestId("form-editor")).toBeVisible();
  await expect(student.locator("#f-hostUniversity")).toHaveValue(/KU Leuven/);
  for (const [id, v] of [["surname", "Bondarenko"], ["givenNames", "Mariia"], ["homeUniversity", "Universität Wien"], ["semester", "2027W"]] as const) {
    if (!(await student.locator(`#f-${id}`).inputValue())) await student.locator(`#f-${id}`).fill(v);
  }
  await student.locator("#f-courses").fill("Media Studies I (6 ECTS)\nEuropean Politics (6 ECTS)\nDutch A1 (3 ECTS)");
  await student.locator("#f-totalEcts").fill("15");
  await student.getByTestId("form-submit").click();
  await expect(student.getByTestId("form-submit")).toHaveCount(0);

  await agent.goto(`/en/office/cases/${c.id}?tab=forms`);
  const office = agent.locator('[data-testid="office-form"][data-kind="LEARNING_AGREEMENT"]');
  await office.getByTestId("form-approve").click();
  // The panel moves on to the next form to review; the list shows the agreement approved.
  await expect.poll(async () => (await db.formDraft.findFirstOrThrow({ where: { caseId: c.id, kind: "LEARNING_AGREEMENT" } })).status).toBe("APPROVED");

  await student.goto("/en/app/applications/LEARNING_AGREEMENT");
  await student.getByTestId("form-mark-submitted").click();
  await student.getByTestId("form-mark-submitted-confirm").click();
  await expect(student.getByTestId("form-submitted-at")).toBeVisible();
  await expect.poll(async () => (await db.case.findUniqueOrThrow({ where: { id: c.id } })).stage).toBe("LEARNING_AGREEMENT");
  await student.goto("/en/app");
  await expect(stepper.locator('li[aria-current="step"]')).toContainText("Learning agreement");
  await expect(stepper.locator('li[data-state="done"]')).toHaveCount(3);
});
