import { z } from "zod";
import { db } from "@/lib/db";
import { defaultTargetSemester, semesterStart } from "@/lib/semester";
import { tr } from "@/lib/utils";
import { evaluateRules } from "@/server/rules/evaluate";
import { interpolationValues, publishedRules } from "@/server/rules/service";
import type { CaseFacts } from "@/server/rules/types";

/**
 * P4 free checklist: the real rules engine on a few answers, in preview mode (nothing is saved).
 * Facts we don't ask for get neutral defaults (no name mismatch, age 19, outside Austria).
 */
const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
export const freeChecklistSchema = z.object({
  citizenship: z.enum(["RU", "UA"]),
  protectionStatus: z.enum(["NONE", "UA_DISPLACED_BLUE_CARD", "OTHER"]).default("NONE"),
  degree: z.enum(["BACHELOR", "MASTER"]),
  universityKey: z.string().min(1).max(40),
  educationLevel: z.enum(["SCHOOL_11Y", "COLLEGE_SPO", "BACHELOR", "SPECIALIST", "MASTER"]).optional(),
  programLanguage: z.enum(["DE", "EN", "DE_EN"]).optional(),
  germanLevel: z.enum(LEVELS).optional(),
});
export type FreeChecklistInput = z.infer<typeof freeChecklistSchema>;

export type FreeItem = { key: string; title: string; instructions: string; category: string; dueAt: string | null; warning: boolean; verify: boolean; sourceUrl: string };

export async function buildFreeChecklist(raw: unknown, locale: string) {
  const input = freeChecklistSchema.parse(raw);
  // Protection status only applies to Ukrainian citizens.
  const protectionStatus = input.citizenship === "UA" ? input.protectionStatus : "NONE";
  const uni = await db.university.findUnique({ where: { key: input.universityKey } });
  if (!uni) throw new Error("unknownUniversity");
  const semester = defaultTargetSemester();
  const waiver = await db.configValue.findUnique({ where: { key: "UA_TUITION_WAIVER_ACTIVE" } });
  const facts: CaseFacts = {
    track: "A",
    citizenship: input.citizenship,
    protectionStatus,
    educationLevel: input.educationLevel ?? (input.degree === "MASTER" ? "BACHELOR" : "SCHOOL_11Y"),
    yearsOfUniversityStudy: input.degree === "MASTER" ? 4 : 0,
    targetDegree: input.degree,
    programLanguage: input.programLanguage,
    germanLevel: input.germanLevel,
    universityKey: uni.key,
    ageAtSemesterStart: 19,
    targetSemester: semester,
    currentCountry: input.citizenship,
    nameMismatch: false,
    uaTuitionWaiverActive: waiver?.value === true,
  };
  const windows = ((uni.config as { nonEuWindows?: Record<string, { end?: string; admissionEnd?: string }> } | null)?.nonEuWindows ?? {})[semester];
  const drafts = evaluateRules(facts, await publishedRules("A"), {
    anchors: {
      SEMESTER_START: semesterStart(semester),
      APPLICATION_DEADLINE: windows?.end ? new Date(`${windows.end}T23:59:00Z`) : null,
      ADMISSION: windows?.admissionEnd ? new Date(`${windows.admissionEnd}T23:59:00Z`) : null,
    },
    values: await interpolationValues(),
  });
  const items: FreeItem[] = drafts.map((d) => ({
    key: d.ruleKey,
    title: tr(d.title, locale),
    instructions: tr(d.instructions, locale),
    category: d.category,
    dueAt: d.officialDueAt?.toISOString() ?? null,
    warning: d.warning,
    verify: d.verify,
    sourceUrl: d.sourceUrl,
  }));
  return { input: { ...input, protectionStatus }, university: uni.name, semester, items };
}

export function freeChecklistUniversities() {
  return db.university.findMany({ orderBy: { name: "asc" }, select: { key: true, name: true, city: true } });
}
