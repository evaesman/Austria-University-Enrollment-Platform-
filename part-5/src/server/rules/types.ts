import { z } from "zod";

export const FACT_KEYS = [
  "track", "citizenship", "protectionStatus", "educationLevel", "yearsOfUniversityStudy", "targetDegree",
  "programLanguage", "germanLevel", "englishLevel", "universityKey", "homeUniversityKey", "ageAtSemesterStart",
  "targetSemester", "currentCountry", "nameMismatch", "uaTuitionWaiverActive",
] as const;
export type FactKey = (typeof FACT_KEYS)[number];

/** Facts about a case that rules are evaluated against (spec 8.1, plus a few documented extras). */
export type CaseFacts = {
  track: "A" | "B";
  citizenship: "RU" | "UA";
  protectionStatus: "NONE" | "UA_DISPLACED_BLUE_CARD" | "OTHER";
  educationLevel: string;
  yearsOfUniversityStudy: number;
  targetDegree?: "BACHELOR" | "MASTER";
  programLanguage?: "DE" | "EN" | "DE_EN";
  germanLevel?: string;
  englishLevel?: string;
  universityKey?: string;
  homeUniversityKey?: string;
  ageAtSemesterStart: number;
  targetSemester: string;
  // extras (DECISIONS D-014)
  currentCountry?: string;
  nameMismatch?: boolean;
  uaTuitionWaiverActive?: boolean;
};

export const OPS = ["eq", "neq", "in", "gte", "lte", "exists"] as const;
export type Op = (typeof OPS)[number];

export type Condition =
  | { all: Condition[] }
  | { any: Condition[] }
  | { not: Condition }
  | { fact: FactKey; op: Op; value?: unknown };

export const conditionSchema: z.ZodType<Condition> = z.lazy(() =>
  z.union([
    z.object({ all: z.array(conditionSchema) }).strict(),
    z.object({ any: z.array(conditionSchema) }).strict(),
    z.object({ not: conditionSchema }).strict(),
    z.object({ fact: z.enum(FACT_KEYS), op: z.enum(OPS), value: z.unknown().optional() }).strict(),
  ]),
);

export const ANCHORS = ["APPLICATION_DEADLINE", "SEMESTER_START", "ADMISSION", "NOMINATION", "HOST_DEADLINE"] as const;
export type Anchor = (typeof ANCHORS)[number];

export const CATEGORIES = ["DOCUMENT", "FORM", "EXAM", "PAYMENT", "APPOINTMENT", "ARRIVAL", "OTHER"] as const;
export const DOC_TYPES = [
  "PASSPORT", "SCHOOL_CERTIFICATE", "SCHOOL_TRANSCRIPT", "DIPLOMA", "DIPLOMA_SUPPLEMENT", "APOSTILLE",
  "CERTIFIED_TRANSLATION", "CRIMINAL_RECORD", "BIRTH_CERTIFICATE", "NAME_CHANGE", "LANGUAGE_CERT", "CV",
  "MOTIVATION_LETTER", "LEARNING_AGREEMENT", "PROOF_OF_FUNDS", "INSURANCE", "ACCOMMODATION", "DISPLACED_ID", "OTHER",
] as const;

export const producesSchema = z.object({
  category: z.enum(CATEGORIES),
  requiredDocumentType: z.enum(DOC_TYPES).nullish(),
  due: z.object({ relativeTo: z.enum(ANCHORS), offsetDays: z.number().int() }).nullish(),
  order: z.number().int().default(100),
  /** Optional overrides; default to the rule's title/description. */
  title: z.record(z.string(), z.string()).nullish(),
  instructions: z.record(z.string(), z.string()).nullish(),
  /** Warning items are shown with an amber marker. */
  warning: z.boolean().optional(),
  /** Create a Deadline row for this item (shown in deadline cards and reminders). */
  deadline: z.boolean().optional(),
});
export type Produces = z.infer<typeof producesSchema>;

export type Localized = Partial<Record<"ru" | "uk" | "en" | "de", string>>;

export type RuleInput = {
  id?: string;
  key: string;
  version: number;
  track: "A" | "B";
  title: Localized;
  description: Localized;
  conditions: Condition;
  produces: Produces;
  sourceUrl: string;
  sourceName?: string;
  verify?: boolean;
};

export type Anchors = Partial<Record<Anchor, Date | null>>;

export type ChecklistItemDraft = {
  ruleId?: string;
  ruleKey: string;
  ruleVersion: number;
  title: Localized;
  instructions: Localized;
  category: (typeof CATEGORIES)[number];
  requiredDocumentType: (typeof DOC_TYPES)[number] | null;
  dueAt: Date | null;
  /** Official date (without buffer), for Deadline rows. */
  officialDueAt: Date | null;
  order: number;
  sourceUrl: string;
  warning: boolean;
  deadline: boolean;
  verify: boolean;
};
