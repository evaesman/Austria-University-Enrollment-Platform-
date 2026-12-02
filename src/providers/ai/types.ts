import { z } from "zod";
import type { DocumentType } from "@prisma/client";

/** What the AI reads from one document. Never contains a passport/ID number (only whether one is present). */
export const docCheckOutputSchema = z.object({
  detectedType: z.string().describe("The document type you see, using the same codes as expectedType, or OTHER"),
  matchesExpectedType: z.boolean(),
  readable: z.boolean().describe("false if blurry, cut off, too dark, or not a document"),
  fullNameLatin: z.string().nullable().describe("Holder's full name in Latin letters as printed, SURNAME first, or null"),
  fullNameNative: z.string().nullable().describe("Holder's full name in Cyrillic as printed, or null"),
  dateOfBirth: z.string().nullable().describe("YYYY-MM-DD or null"),
  issueDate: z.string().nullable().describe("YYYY-MM-DD or null"),
  expiryDate: z.string().nullable().describe("YYYY-MM-DD or null"),
  issuingCountry: z.string().nullable().describe("ISO 3166-1 alpha-2 or null"),
  documentLanguage: z.string().nullable().describe("ISO 639-1 code of the main language, or null"),
  hasApostille: z.boolean().nullable(),
  isTranslation: z.boolean(),
  documentNumberPresent: z.boolean().describe("Whether a document/passport number is visible. NEVER write the number itself."),
  findings: z.array(
    z.object({
      code: z.string().describe("SHORT_UPPER_SNAKE code, e.g. MISSING_PAGE, NO_STAMP, NOT_SIGNED, LOW_QUALITY"),
      severity: z.enum(["INFO", "WARN", "FAIL"]),
      message: z.string().describe("One plain-English sentence for a non-expert, no legal advice"),
    }),
  ),
  confidence: z.number().describe("0 to 1: how sure you are about the fields above"),
});
export type DocCheckOutput = z.infer<typeof docCheckOutputSchema>;

export type DocCheckInput = {
  expectedType: DocumentType;
  file: { data: Buffer; mimeType: string; fileName: string };
  /** Student's language for finding messages (ru, uk, en, de). */
  locale: string;
};

export type AIUsage = { inputTokens: number; outputTokens: number };
export type AIResult<T> = { data: T; usage: AIUsage; latencyMs: number; model: string };

export class AIUnavailableError extends Error {
  constructor(
    message: string,
    public reason: "unsupported_format" | "refusal" | "invalid_output" | "api_error" | "not_allowed",
  ) {
    super(message);
  }
}

// ───────────────────────────── Chat reply (section 7.4) ─────────────────────────────

export const chatReplyOutputSchema = z.object({
  reply: z.string().describe("The answer to the student, in their language, markdown-lite (bold, lists, links). Empty if needsHuman."),
  confidence: z.number().describe("0 to 1: how sure you are that the reply is correct and fully supported by the context"),
  usedSources: z.array(z.string()).describe("ids of the context sources the reply relies on, e.g. rule:A.apostille_school"),
  needsHuman: z.boolean().describe("true when a person should answer instead (out of scope, sensitive, or not in the context)"),
  reason: z.string().describe("One short sentence for staff: why this answer, or why a person is needed"),
});
export type ChatReplyOutput = z.infer<typeof chatReplyOutputSchema>;

export type ChatSourceKind = "rule" | "checklist" | "deadline" | "document" | "guide" | "case";
export type ChatSource = { id: string; kind: ChatSourceKind; label: string; checkedAt?: string | null; url?: string | null };

/** Everything the AI may use, built from this student's case only. Dates are YYYY-MM-DD. */
export type ChatContextData = {
  locale: string;
  student: { firstName: string; citizenship: string | null; protectionStatus: string | null; educationLevel: string | null };
  case: { track: string; stage: string; target: string | null; semester: string; packageTier: string | null; agentName: string | null };
  checklist: { sourceId: string; title: string; status: string; category: string; dueAt: string | null }[];
  deadlines: { sourceId: string; title: string; dueAt: string }[];
  documents: { sourceId: string; type: string; status: string; findings: string[]; reviewNote: string | null }[];
  rules: { sourceId: string; title: string; checkedAt: string; sourceUrl: string; summary: string }[];
  guides: { sourceId: string; title: string; summary: string }[];
  sources: ChatSource[];
};

export type ChatReplyInput = {
  locale: string;
  question: string;
  history: { role: "student" | "staff" | "ai"; text: string }[];
  context: ChatContextData;
};

// ───────────────────────────── Form pre-fill (section 9) ─────────────────────────────

export type PrefillInput = {
  kind: string;
  fields: string[];
  profile: {
    passportName: string | null;
    dateOfBirth: string | null;
    citizenship: string | null;
    email: string;
    educationLevel: string | null;
    germanLevel: string | null;
    englishLevel: string | null;
    homeUniversity: string | null;
    programAtHome: string | null;
    ectsCompleted: number | null;
  };
  caseInfo: { university: string | null; program: string | null; semester: string; hostUniversity: string | null };
  /** Extracted fields of the case's checked documents (never document numbers). */
  documents: { type: string; fullNameLatin?: string | null; dateOfBirth?: string | null; issueDate?: string | null; expiryDate?: string | null }[];
};
/** field key → value and where it came from ("profile.x", "document:TYPE", "case.x"). */
export type PrefillOutput = Record<string, { value: string; source: string }>;

export const prefillOutputSchema = z.object({
  fields: z.array(
    z.object({
      key: z.string().describe("One of the requested field keys"),
      value: z.string().describe("The value, copied from the input; dates as YYYY-MM-DD"),
      source: z.string().describe('Where it came from, e.g. "profile.dateOfBirth", "document:PASSPORT", "case.target"'),
    }),
  ),
});

/** Program ranking (spec 9): quiz summary + candidate programs → ranked list with one-sentence reasons. */
export type RankingInput = {
  locale: "ru" | "uk" | "en" | "de";
  /** Suggested fields in order, and the practical answers (level, language, German level, budget, city). */
  fields: string[];
  preferences: Record<string, string>;
  programs: { id: string; name: string; university: string; city: string; field: string; language: string; germanRequired: string | null }[];
};
export type RankingOutput = { programId: string; reason: string }[];

export const rankingOutputSchema = z.object({
  ranking: z.array(
    z.object({
      programId: z.string().describe("Id of one of the given programs"),
      reason: z.string().describe("One sentence in the requested language on why it fits; facts from the input only"),
    }),
  ),
});

export interface AIProvider {
  name: "anthropic" | "mock";
  model: string;
  /** True when data leaves our infrastructure (decides what we may send). */
  external: boolean;
  documentCheck(input: DocCheckInput): Promise<AIResult<DocCheckOutput>>;
  chatReply(input: ChatReplyInput): Promise<AIResult<ChatReplyOutput>>;
  prefill(input: PrefillInput): Promise<AIResult<PrefillOutput>>;
  rankPrograms(input: RankingInput): Promise<AIResult<RankingOutput>>;
}
