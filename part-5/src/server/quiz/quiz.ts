import { z } from "zod";

/**
 * Orientation quiz (P3): 11 questions, rule-based scoring. Pure module (no DB) so it can be unit
 * tested and shared by the client form. Texts live in i18n under `quiz.questions.<id>`.
 */

export const FIELDS = [
  "computer_science",
  "engineering",
  "natural_sciences",
  "medicine",
  "psychology",
  "social_sciences",
  "economics",
  "business",
  "architecture",
  "arts_humanities",
] as const;
export type Field = (typeof FIELDS)[number];

type Points = Partial<Record<Field, number>>;
type Option = { id: string; points?: Points };
export type Question = { id: string; kind: "single" | "multi"; options: Option[]; max?: number; scoring: boolean };

export const QUESTIONS: Question[] = [
  { id: "level", kind: "single", scoring: false, options: [{ id: "BACHELOR" }, { id: "MASTER" }] },
  { id: "language", kind: "single", scoring: false, options: [{ id: "DE" }, { id: "EN" }, { id: "ANY" }] },
  { id: "german", kind: "single", scoring: false, options: [{ id: "NONE" }, { id: "A" }, { id: "B" }, { id: "C" }] },
  { id: "budget", kind: "single", scoring: false, options: [{ id: "LOW" }, { id: "MID" }, { id: "HIGH" }] },
  { id: "city", kind: "single", scoring: false, options: [{ id: "Vienna" }, { id: "Graz" }, { id: "Innsbruck" }, { id: "Linz" }, { id: "Salzburg" }, { id: "ANY" }] },
  {
    id: "subjects",
    kind: "multi",
    max: 3,
    scoring: true,
    options: [
      { id: "math", points: { computer_science: 2, engineering: 2, economics: 1 } },
      { id: "physics", points: { engineering: 2, natural_sciences: 2, architecture: 1 } },
      { id: "biology", points: { natural_sciences: 2, medicine: 2, psychology: 1 } },
      { id: "languages", points: { arts_humanities: 2, social_sciences: 1 } },
      { id: "history", points: { social_sciences: 2, arts_humanities: 1 } },
      { id: "art", points: { arts_humanities: 2, architecture: 2 } },
      { id: "economics", points: { economics: 2, business: 2 } },
      { id: "informatics", points: { computer_science: 3 } },
    ],
  },
  {
    id: "enjoy",
    kind: "single",
    scoring: true,
    options: [
      { id: "puzzles", points: { computer_science: 3, engineering: 1 } },
      { id: "building", points: { engineering: 3, architecture: 1 } },
      { id: "people", points: { psychology: 3, social_sciences: 1 } },
      { id: "caring", points: { medicine: 3, psychology: 1 } },
      { id: "creating", points: { arts_humanities: 2, architecture: 2 } },
      { id: "organising", points: { business: 3, economics: 1 } },
      { id: "nature", points: { natural_sciences: 3 } },
    ],
  },
  {
    id: "strengths",
    kind: "multi",
    max: 3,
    scoring: true,
    options: [
      { id: "logic", points: { computer_science: 2, engineering: 1 } },
      { id: "communication", points: { business: 1, social_sciences: 1, arts_humanities: 1 } },
      { id: "creativity", points: { arts_humanities: 2, architecture: 1 } },
      { id: "empathy", points: { psychology: 2, medicine: 1 } },
      { id: "numbers", points: { economics: 2, business: 1, natural_sciences: 1 } },
      { id: "detail", points: { medicine: 1, natural_sciences: 1, engineering: 1 } },
    ],
  },
  {
    id: "workplace",
    kind: "single",
    scoring: true,
    options: [
      { id: "lab", points: { natural_sciences: 2, medicine: 1 } },
      { id: "computer", points: { computer_science: 2, economics: 1 } },
      { id: "field", points: { engineering: 1, social_sciences: 1, natural_sciences: 1 } },
      { id: "withPeople", points: { psychology: 2, business: 1, medicine: 1 } },
      { id: "studio", points: { architecture: 2, arts_humanities: 2 } },
    ],
  },
  {
    id: "career",
    kind: "single",
    scoring: true,
    options: [
      { id: "tech", points: { computer_science: 3, engineering: 1 } },
      { id: "research", points: { natural_sciences: 2, psychology: 1, social_sciences: 1 } },
      { id: "finance", points: { economics: 2, business: 2 } },
      { id: "public", points: { social_sciences: 3 } },
      { id: "health", points: { medicine: 3, psychology: 1 } },
      { id: "culture", points: { arts_humanities: 3 } },
      { id: "design", points: { architecture: 3 } },
    ],
  },
  {
    id: "project",
    kind: "single",
    scoring: true,
    options: [
      { id: "app", points: { computer_science: 3 } },
      { id: "experiment", points: { natural_sciences: 3 } },
      { id: "startup", points: { business: 3 } },
      { id: "building", points: { architecture: 3, engineering: 1 } },
      { id: "society", points: { social_sciences: 2, psychology: 1 } },
      { id: "data", points: { economics: 2, computer_science: 1 } },
      { id: "machine", points: { engineering: 3 } },
    ],
  },
];

export const QUESTION_IDS = QUESTIONS.map((q) => q.id);

export const answersSchema = z
  .record(z.string(), z.union([z.string(), z.array(z.string())]))
  .superRefine((a, ctx) => {
    for (const q of QUESTIONS) {
      const v = a[q.id];
      const ids = q.options.map((o) => o.id);
      const values = Array.isArray(v) ? v : v ? [v] : [];
      if (!values.length) ctx.addIssue({ code: "custom", message: `missing ${q.id}`, path: [q.id] });
      if (q.kind === "single" && values.length > 1) ctx.addIssue({ code: "custom", message: `one answer for ${q.id}`, path: [q.id] });
      if (q.max && values.length > q.max) ctx.addIssue({ code: "custom", message: `too many for ${q.id}`, path: [q.id] });
      if (values.some((x) => !ids.includes(x))) ctx.addIssue({ code: "custom", message: `unknown option for ${q.id}`, path: [q.id] });
    }
  });
export type QuizAnswers = Record<string, string | string[]>;

const list = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);

/** Points per field from the interest questions. Ties keep the FIELDS order. */
export function scoreFields(answers: QuizAnswers): { field: Field; score: number }[] {
  const score = new Map<Field, number>(FIELDS.map((f) => [f, 0]));
  for (const q of QUESTIONS.filter((x) => x.scoring)) {
    for (const id of list(answers[q.id])) {
      const opt = q.options.find((o) => o.id === id);
      for (const [f, p] of Object.entries(opt?.points ?? {})) score.set(f as Field, (score.get(f as Field) ?? 0) + (p ?? 0));
    }
  }
  return FIELDS.map((field) => ({ field, score: score.get(field)! })).sort((a, b) => b.score - a.score || FIELDS.indexOf(a.field) - FIELDS.indexOf(b.field));
}

export function suggestedFields(answers: QuizAnswers, n = 3): Field[] {
  return scoreFields(answers).slice(0, n).map((s) => s.field);
}

export type ProgramForMatch = {
  id: string;
  field: string;
  degree: "BACHELOR" | "MASTER";
  language: "DE" | "EN" | "DE_EN";
  germanRequired: string | null;
  city: string;
};

/** Reason codes shown as one sentence each (i18n `quiz.reasons.*`). */
export type ReasonCode = "field" | "english" | "german" | "germanPrep" | "bilingual" | "city" | "budgetVienna";

/**
 * Rule-based program ranking for the result page: programs in a suggested field, at the chosen
 * degree level, that the student can study in (language). Ordered by field rank, then language
 * fit, then city. Returns up to `limit` programs with their reason codes.
 */
export function matchPrograms(answers: QuizAnswers, programs: ProgramForMatch[], limit = 6) {
  const fields = suggestedFields(answers);
  const level = answers.level === "MASTER" ? "MASTER" : "BACHELOR";
  const lang = answers.language as string;
  const city = answers.city as string;
  const germanLevel = answers.german as string;
  const scored = programs
    .filter((p) => p.degree === level && fields.includes(p.field as Field))
    .filter((p) => (lang === "EN" ? p.language !== "DE" : lang === "DE" ? p.language !== "EN" : true))
    .map((p) => {
      const reasons: ReasonCode[] = ["field"];
      let score = (3 - fields.indexOf(p.field as Field)) * 10;
      if (p.language === "EN") reasons.push("english");
      else if (p.language === "DE_EN") reasons.push("bilingual");
      if (p.language !== "EN") {
        if (germanLevel === "C") {
          reasons.push("german");
          score += 2;
        } else reasons.push("germanPrep");
      }
      if (lang === "EN" && p.language === "EN") score += 3;
      if (city !== "ANY" && p.city === city) {
        reasons.push("city");
        score += 4;
      }
      if (answers.budget === "LOW" && p.city === "Vienna") reasons.push("budgetVienna");
      return { programId: p.id, field: p.field as Field, score, reasons };
    })
    .sort((a, b) => b.score - a.score || a.programId.localeCompare(b.programId));
  return scored.slice(0, limit);
}
