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

export interface AIProvider {
  name: "anthropic" | "mock";
  model: string;
  /** True when data leaves our infrastructure (decides what we may send). */
  external: boolean;
  documentCheck(input: DocCheckInput): Promise<AIResult<DocCheckOutput>>;
  // TODO(mvp): chatReply / intake / prefill land in M4–M5.
}
