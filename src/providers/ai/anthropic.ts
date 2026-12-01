import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { AIUnavailableError, docCheckOutputSchema, type AIProvider, type DocCheckInput, type DocCheckOutput } from "./types";
import { maskDeep, maskIdNumbers } from "./mask";

const LANGUAGE: Record<string, string> = { ru: "Russian", uk: "Ukrainian", en: "English", de: "German" };

/** Formats Claude can read. HEIC is accepted for upload but goes to a person directly. */
const IMAGE_TYPES = ["image/jpeg", "image/png"] as const;

const DOC_CHECK_SYSTEM = `You check scanned documents for an education consultancy that helps students from Russia and Ukraine apply to Austrian universities.
For each file you get the document type the student says it is. Read the file and fill in the fields.

Rules:
- Copy names exactly as printed. For fullNameLatin put the SURNAME first, then given names, in capitals (e.g. "IVANOVA-PETROVA OLGA"). If only Cyrillic is printed, leave fullNameLatin null and fill fullNameNative.
- Never write any passport, ID, or document number anywhere in your answer. Only say whether one is present.
- Dates as YYYY-MM-DD. Use null when a field is not on the document; do not guess.
- Add a finding for each real problem a reviewer should see: unreadable or cut-off parts, a missing page, missing stamp or signature, a translation without the translator's certification, an apostille missing where the document is foreign. Use FAIL only when the document cannot be used as uploaded, WARN when a person should look, INFO for neutral notes.
- Messages are one short plain sentence each, in the language the request names, for a student who is not an expert. Describe what you see; do not give legal advice and do not say whether the university will accept it.
- confidence reflects how clearly you could read the fields.

Document type codes: PASSPORT, SCHOOL_CERTIFICATE, SCHOOL_TRANSCRIPT, DIPLOMA, DIPLOMA_SUPPLEMENT, APOSTILLE, CERTIFIED_TRANSLATION, CRIMINAL_RECORD, BIRTH_CERTIFICATE, NAME_CHANGE, LANGUAGE_CERT, CV, MOTIVATION_LETTER, LEARNING_AGREEMENT, PROOF_OF_FUNDS, INSURANCE, ACCOMMODATION, DISPLACED_ID, OTHER.`;

export class AnthropicAIProvider implements AIProvider {
  name = "anthropic" as const;
  external = true;
  model = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";
  private client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 120_000 });

  private fileBlock(input: DocCheckInput): Anthropic.Beta.BetaContentBlockParam {
    const data = input.file.data.toString("base64");
    if (input.file.mimeType === "application/pdf") {
      return { type: "document", source: { type: "base64", media_type: "application/pdf", data } };
    }
    if ((IMAGE_TYPES as readonly string[]).includes(input.file.mimeType)) {
      return { type: "image", source: { type: "base64", media_type: input.file.mimeType as (typeof IMAGE_TYPES)[number], data } };
    }
    throw new AIUnavailableError(`AI check does not support ${input.file.mimeType}`, "unsupported_format");
  }

  async documentCheck(input: DocCheckInput) {
    const block = this.fileBlock(input);
    const started = Date.now();
    let inputTokens = 0;
    let outputTokens = 0;
    // Structured output is validated against the zod schema; one retry, then the caller escalates to a person.
    for (let attempt = 1; attempt <= 2; attempt++) {
      let res;
      try {
        res = await this.client.beta.messages.parse({
          model: this.model,
          max_tokens: 16000,
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          output_config: { effort: "medium", format: betaZodOutputFormat(docCheckOutputSchema) },
          system: [{ type: "text", text: DOC_CHECK_SYSTEM, cache_control: { type: "ephemeral" } }],
          messages: [
            {
              role: "user",
              content: [block, { type: "text", text: maskIdNumbers(
                    `The student uploaded this as: ${input.expectedType}. File name: ${input.file.fileName}. Write the finding messages in ${LANGUAGE[input.locale] ?? "English"}.`,
                  ) }],
            },
          ],
        });
      } catch (err) {
        if (err instanceof Anthropic.APIError) throw new AIUnavailableError(`Anthropic API ${err.status}: ${err.message}`, "api_error");
        throw new AIUnavailableError(String(err), "api_error");
      }
      inputTokens += res.usage.input_tokens + (res.usage.cache_read_input_tokens ?? 0) + (res.usage.cache_creation_input_tokens ?? 0);
      outputTokens += res.usage.output_tokens;
      if (res.stop_reason === "refusal") throw new AIUnavailableError("Model declined the document", "refusal");
      const parsed = docCheckOutputSchema.safeParse(res.parsed_output);
      if (parsed.success) {
        const data: DocCheckOutput = maskDeep(parsed.data);
        return { data, usage: { inputTokens, outputTokens }, latencyMs: Date.now() - started, model: res.model };
      }
    }
    throw new AIUnavailableError("Output did not match the schema twice", "invalid_output");
  }
}
