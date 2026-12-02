import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { CS_QUIZ, takeQuiz } from "./helpers";

const db = new PrismaClient();
test.afterAll(() => db.$disconnect());

// e2e 1: quiz → sign-up (keeps the quiz result) → wizard → checklist.
test("RU bachelor's applicant, German program, A2 → checklist has supplementary exams, VWU and apostille", async ({ page }) => {
  const email = `ivan.${Date.now()}@example.test`;
  await takeQuiz(page, CS_QUIZ);
  await expect(page.getByTestId("suggested-field").first()).toHaveAttribute("data-field", "computer_science");
  await expect(page.getByTestId("matched-program").first()).toBeVisible();
  await page.getByTestId("quiz-signup").click();
  await expect(page).toHaveURL(/\/en\/sign-up\?track=A/);
  await page.locator("#name").fill("Pyotr Sidorov");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill("Sup3rSecret!pw");
  await page.getByTestId("signup-accept").check();
  await page.getByTestId("signup-submit").click();
  await expect(page).toHaveURL(/\/en\/app\/profile\?onboarding=1/);

  // Step 1: about you
  await page.getByTestId("citizenship-RU").check();
  await page.locator("#dateOfBirth").fill("2008-05-01");
  await page.locator("#currentCountry").selectOption("RU");
  await page.getByTestId("wizard-next").click();
  // Step 2: education
  await page.locator("#educationLevel").selectOption("SCHOOL_11Y");
  await page.locator("#yearsOfUniversityStudy").fill("0");
  await page.getByTestId("wizard-next").click();
  // Step 3: languages
  await page.locator("#germanLevel").selectOption("A2");
  await page.locator("#englishLevel").selectOption("B1");
  await page.getByTestId("wizard-next").click();
  // Step 4: target: a German-taught bachelor's at Uni Wien
  await page.locator("#targetProgramId").selectOption({ label: "Computer Science (BSc) · DE" });
  await page.getByTestId("wizard-next").click();
  // Step 5: notifications
  await page.getByTestId("wizard-finish").click();

  await expect(page).toHaveURL(/\/en\/app\/checklist/);
  for (const key of ["A.school.supplementary_exams", "A.german.vwu", "A.school.apostille"]) {
    await expect(page.locator(`[data-testid=checklist-item][data-rule="${key}"]`)).toBeVisible();
  }
  await expect(page.getByText("Expect 2 supplementary exams")).toBeVisible();
  await expect(page.getByText("Preparatory program (VWU) and EPD German exam")).toBeVisible();
  await expect(page.getByText("Get an apostille on your school certificate")).toBeVisible();

  // The anonymous quiz result now belongs to the new account.
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  expect(await db.quizResult.count({ where: { userId: user.id } })).toBe(1);
});
