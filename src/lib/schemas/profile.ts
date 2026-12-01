import { z } from "zod";

export const LANGUAGE_LEVELS = ["NONE", "A1", "A2", "B1", "B2", "C1", "C2"] as const;
export const EDUCATION_LEVELS = ["SCHOOL_11Y", "COLLEGE_SPO", "BACHELOR", "SPECIALIST", "MASTER"] as const;
export const COUNTRIES = ["RU", "UA", "AT", "DE", "PL", "CZ", "GE", "AM", "KZ", "RS", "TR", "OTHER"] as const;

const optionalInt = (min: number, max: number) =>
  z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().int().min(min).max(max).optional());

/** Shared between the profile wizard/form (client) and the server action. */
export const profileSchema = z.object({
  citizenship: z.enum(["RU", "UA"]),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** Name exactly as in the passport (Latin letters, surname first). Used to cross-check documents. */
  passportName: z.preprocess(
    (v) => (typeof v === "string" ? v.trim().toUpperCase() || undefined : v ?? undefined),
    z.string().max(120).regex(/^[A-Z' -]+$/).optional(),
  ),
  protectionStatus: z.enum(["NONE", "UA_DISPLACED_BLUE_CARD", "OTHER"]),
  currentCountry: z.enum(COUNTRIES),
  educationLevel: z.enum(EDUCATION_LEVELS),
  yearsOfUniversityStudy: optionalInt(0, 10).default(0),
  germanLevel: z.enum(LANGUAGE_LEVELS),
  englishLevel: z.enum(LANGUAGE_LEVELS),
  budgetMonthlyEur: optionalInt(0, 100000),
  homeUniversityId: z.string().optional().nullable(),
  programAtHome: z.string().max(200).optional().nullable(),
  ectsCompleted: optionalInt(0, 600),
  preferredChannel: z.enum(["EMAIL", "TELEGRAM"]),
  targetProgramId: z.string().optional().nullable(),
  targetErasmusPartnerId: z.string().optional().nullable(),
  targetSemester: z.string().regex(/^\d{4}[WS]$/),
});
export type ProfileInput = z.infer<typeof profileSchema>;

/** Fields that the rules engine depends on: changing them re-runs the rules. */
export const RULE_FIELDS: (keyof ProfileInput)[] = [
  "citizenship", "dateOfBirth", "protectionStatus", "currentCountry", "educationLevel", "yearsOfUniversityStudy",
  "germanLevel", "englishLevel", "homeUniversityId", "targetProgramId", "targetErasmusPartnerId", "targetSemester",
];

export const passwordChangeSchema = z.object({ current: z.string().min(1), next: z.string().min(10).max(200) });
