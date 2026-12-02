import { PDFDocument } from "pdf-lib";
import type { RankingInput, RankingOutput, AIProvider, ChatReplyInput, DocCheckInput, DocCheckOutput, PrefillInput } from "./types";
import { mockChatReply } from "./mock-chat";
import { mockPrefill } from "./mock-prefill";

/**
 * Deterministic stand-in for the Claude document check, used when ANTHROPIC_API_KEY is not set.
 * It cannot read pixels. Seed and test PDFs carry what a reader would see in the PDF "Keywords"
 * metadata as `doccheck:{json}` (see `src/server/documents/sample-pdf.ts`). Anything else gets an
 * honest "could not read automatically" result so a person reviews it.
 */
export const MOCK_MARKER = "doccheck:";

export async function readEmbeddedDocData(data: Buffer, mimeType: string): Promise<Partial<DocCheckOutput> | null> {
  if (mimeType !== "application/pdf") return null;
  try {
    const pdf = await PDFDocument.load(data, { updateMetadata: false, ignoreEncryption: true });
    const kw = pdf.getKeywords();
    if (!kw?.startsWith(MOCK_MARKER)) return null;
    return JSON.parse(kw.slice(MOCK_MARKER.length));
  } catch {
    return null;
  }
}

export class MockAIProvider implements AIProvider {
  name = "mock" as const;
  model = "mock-doc-check-v1";
  external = false;

  async documentCheck(input: DocCheckInput) {
    const started = Date.now();
    const embedded = await readEmbeddedDocData(input.file.data, input.file.mimeType);
    const base: DocCheckOutput = {
      detectedType: input.expectedType,
      matchesExpectedType: true,
      readable: true,
      fullNameLatin: null,
      fullNameNative: null,
      dateOfBirth: null,
      issueDate: null,
      expiryDate: null,
      issuingCountry: null,
      documentLanguage: null,
      hasApostille: null,
      isTranslation: false,
      documentNumberPresent: false,
      findings: [],
      confidence: 0.9,
    };
    const data: DocCheckOutput = embedded
      ? { ...base, ...embedded, findings: embedded.findings ?? [] }
      : {
          ...base,
          confidence: 0.3,
          findings: [{ code: "NOT_READ_AUTOMATICALLY", severity: "INFO", message: "The automatic check could not read this file. A person will check it." }],
        };
    if (embedded && embedded.detectedType && embedded.matchesExpectedType === undefined) {
      data.matchesExpectedType = embedded.detectedType === input.expectedType;
    }
    return { data, usage: { inputTokens: 0, outputTokens: 0 }, latencyMs: Date.now() - started, model: this.model };
  }

  async chatReply(input: ChatReplyInput) {
    const started = Date.now();
    return { data: mockChatReply(input), usage: { inputTokens: 0, outputTokens: 0 }, latencyMs: Date.now() - started, model: "mock-chat-v1" };
  }

  async prefill(input: PrefillInput) {
    const started = Date.now();
    return { data: mockPrefill(input), usage: { inputTokens: 0, outputTokens: 0 }, latencyMs: Date.now() - started, model: "mock-prefill-v1" };
  }

  async rankPrograms(input: RankingInput) {
    const started = Date.now();
    return { data: mockRanking(input), usage: { inputTokens: 0, outputTokens: 0 }, latencyMs: Date.now() - started, model: "mock-ranking-v1" };
  }
}


const RANK_TEXT = {
  en: (field: string, lang: string, city: string) => `Fits your interest in ${field}; taught in ${lang}, in ${city}.`,
  de: (field: string, lang: string, city: string) => `Passt zu Ihrem Interesse an ${field}; Unterricht auf ${lang}, in ${city}.`,
  ru: (field: string, lang: string, city: string) => `Подходит к вашему интересу к направлению «${field}»; обучение на языке: ${lang}, город: ${city}.`,
  uk: (field: string, lang: string, city: string) => `Відповідає вашому інтересу до напряму «${field}»; навчання мовою: ${lang}, місто: ${city}.`,
} as const;

/** Deterministic ranking: keeps the order of the suggested fields, then the input order. */
export function mockRanking(input: RankingInput): RankingOutput {
  const order = (f: string) => (input.fields.indexOf(f) + 1 || 99);
  return [...input.programs]
    .sort((a, b) => order(a.field) - order(b.field))
    .map((p) => ({ programId: p.id, reason: RANK_TEXT[input.locale](p.field.replace(/_/g, " "), p.language === "EN" ? "English" : p.language === "DE" ? "German" : "German/English", p.city) }));
}
