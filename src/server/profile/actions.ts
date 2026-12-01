"use server";
import { revalidatePath } from "next/cache";
import { hash, verify } from "@node-rs/argon2";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { assertCan } from "@/lib/permissions";
import { profileSchema, passwordChangeSchema, type ProfileInput } from "@/lib/schemas/profile";
import { applyRulesToCase, serializeDiff, type CaseWithContext } from "@/server/rules/service";
import { getStudentCase } from "@/server/cases/student-case";

type Result = { ok: true; diff?: ReturnType<typeof serializeDiff>; summary?: { added: number; removed: number; changed: number; isEmpty: boolean } } | { ok: false; error: string };

async function context() {
  const user = await requireUser(["STUDENT"]);
  const c = await getStudentCase(user.id);
  if (!c) throw new Error("No case");
  assertCan(user, "profile:update", { studentId: c.studentId });
  return { user, c };
}

function profileData(input: ProfileInput) {
  return {
    citizenship: input.citizenship,
    dateOfBirth: new Date(`${input.dateOfBirth}T00:00:00Z`),
    passportName: input.passportName ?? null,
    protectionStatus: input.citizenship === "UA" ? input.protectionStatus : "NONE",
    currentCountry: input.currentCountry,
    educationLevel: input.educationLevel,
    yearsOfUniversityStudy: input.yearsOfUniversityStudy ?? 0,
    germanLevel: input.germanLevel === "NONE" ? null : input.germanLevel,
    englishLevel: input.englishLevel === "NONE" ? null : input.englishLevel,
    budgetMonthlyEur: input.budgetMonthlyEur ?? null,
    homeUniversityId: input.homeUniversityId || null,
    programAtHome: input.programAtHome || null,
    ectsCompleted: input.ectsCompleted ?? null,
    preferredChannel: input.preferredChannel,
  } as const;
}

/** Build an in-memory copy of the case with the new profile + target, for a dry-run diff. */
async function virtualCase(base: CaseWithContext, input: ProfileInput): Promise<CaseWithContext> {
  const [program, partner, homeUni] = await Promise.all([
    input.targetProgramId ? db.program.findUnique({ where: { id: input.targetProgramId }, include: { university: true } }) : null,
    input.targetErasmusPartnerId ? db.erasmusPartner.findUnique({ where: { id: input.targetErasmusPartnerId } }) : null,
    input.homeUniversityId ? db.university.findUnique({ where: { id: input.homeUniversityId } }) : null,
  ]);
  const profile = { ...base.student.profile!, ...profileData(input), homeUniversity: homeUni };
  return {
    ...base,
    targetSemester: input.targetSemester,
    targetProgramId: program?.id ?? null,
    targetProgram: program,
    targetErasmusPartnerId: partner?.id ?? null,
    targetErasmusPartner: partner,
    student: { ...base.student, profile },
  };
}

/** Preview what changes in the checklist if this profile is saved. Nothing is written. */
export async function previewProfileChange(raw: unknown, locale: string): Promise<Result> {
  const parsed = profileSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "invalidForm" };
  const { c } = await context();
  const { diff, summary } = await applyRulesToCase(c.id, { dryRun: true, mutate: (b) => virtualCase(b, parsed.data) });
  return { ok: true, diff: serializeDiff(diff, locale), summary };
}

/** Save the profile and target, then re-run the rules engine. */
export async function saveProfile(raw: unknown, opts: { completeOnboarding?: boolean } = {}): Promise<Result> {
  const parsed = profileSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "invalidForm" };
  const { user, c } = await context();
  const input = parsed.data;
  if (c.track === "A" && input.targetProgramId && !(await db.program.findUnique({ where: { id: input.targetProgramId } }))) return { ok: false, error: "invalidForm" };
  if (c.track === "B" && input.targetErasmusPartnerId && !(await db.erasmusPartner.findUnique({ where: { id: input.targetErasmusPartnerId } }))) return { ok: false, error: "invalidForm" };

  await db.$transaction([
    db.studentProfile.update({
      where: { userId: user.id },
      data: { ...profileData(input), ...(opts.completeOnboarding ? { onboardingCompletedAt: new Date() } : {}) },
    }),
    db.case.update({
      where: { id: c.id },
      data: {
        targetSemester: input.targetSemester,
        targetProgramId: c.track === "A" ? input.targetProgramId || null : null,
        targetErasmusPartnerId: c.track === "B" ? input.targetErasmusPartnerId || null : null,
      },
    }),
  ]);
  const { summary } = await applyRulesToCase(c.id, { actorId: user.id, reason: opts.completeOnboarding ? "onboarding" : "profile" });
  revalidatePath("/[locale]/app", "layout");
  return { ok: true, summary };
}

export async function changePassword(raw: unknown): Promise<Result> {
  const user = await requireUser();
  const parsed = passwordChangeSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "passwordTooShort" };
  const u = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  if (u.passwordHash && !(await verify(u.passwordHash, parsed.data.current))) return { ok: false, error: "wrongPassword" };
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hash(parsed.data.next) } });
  return { ok: true };
}
