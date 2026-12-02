import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import {
  rankingOutputSchema,
  type RankingInput,
  AIUnavailableError, chatReplyOutputSchema, docCheckOutputSchema, prefillOutputSchema,
  type AIProvider, type ChatReplyInput, type ChatReplyOutput, type DocCheckInput, type DocCheckOutput, type PrefillInput, type PrefillOutput,
} from "./types";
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

const CHAT_SYSTEM = `You are the assistant in the case chat of an education consultancy that helps students from Russia and Ukraine apply to Austrian public universities (Track A) and Erasmus+ students (Track B).
You answer one student about their own application, using ONLY the CONTEXT you are given (their case, open checklist items, documents, deadlines, published rules and guide articles).

Rules:
- Reply in the student's language (named in the request). Short, friendly, plain words. Markdown-lite only: bold, lists, links.
- Use only facts in the CONTEXT. Never invent deadlines, amounts, requirements or document rules. If the answer is not in the CONTEXT, set needsHuman=true and leave reply empty.
- Write any date as DD.MM.YYYY, and only dates that appear in the CONTEXT. Mention money amounts only if they appear in the CONTEXT.
- Cite what you used: put the ids of the sources in usedSources (e.g. "rule:A.apostille_school", "item:...").
- This is guidance, not legal advice. Never promise admission, a visa, a residence permit or an Erasmus place.
- For refusals, appeals, legal status changes, criminal records, sanctions or banking/payment compliance: do not answer the substance. Set needsHuman=true.
- If the student asks for a person, set needsHuman=true.
- confidence: how sure you are that the reply is correct and fully supported by the CONTEXT.
- reason: one short sentence for staff.`;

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

  async chatReply(input: ChatReplyInput) {
    const started = Date.now();
    let inputTokens = 0;
    let outputTokens = 0;
    // The context never contains document numbers; mask anyway in case a student typed one.
    const history = input.history.slice(-10).map((m) => `${m.role.toUpperCase()}: ${maskIdNumbers(m.text)}`).join("\n");
    const userText = maskIdNumbers(
      `Student's language: ${LANGUAGE[input.locale] ?? "English"}\n\nCONTEXT (JSON):\n${JSON.stringify(input.context)}\n\nRECENT MESSAGES:\n${history || "(none)"}\n\nQUESTION:\n${input.question}`,
    );
    for (let attempt = 1; attempt <= 2; attempt++) {
      let res;
      try {
        res = await this.client.beta.messages.parse({
          model: this.model,
          max_tokens: 4000,
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          output_config: { effort: "low", format: betaZodOutputFormat(chatReplyOutputSchema) },
          system: [{ type: "text", text: CHAT_SYSTEM, cache_control: { type: "ephemeral" } }],
          messages: [{ role: "user", content: [{ type: "text", text: userText }] }],
        });
      } catch (err) {
        if (err instanceof Anthropic.APIError) throw new AIUnavailableError(`Anthropic API ${err.status}: ${err.message}`, "api_error");
        throw new AIUnavailableError(String(err), "api_error");
      }
      inputTokens += res.usage.input_tokens + (res.usage.cache_read_input_tokens ?? 0) + (res.usage.cache_creation_input_tokens ?? 0);
      outputTokens += res.usage.output_tokens;
      if (res.stop_reason === "refusal") throw new AIUnavailableError("Model declined", "refusal");
      const parsed = chatReplyOutputSchema.safeParse(res.parsed_output);
      if (parsed.success) {
        const data: ChatReplyOutput = { ...parsed.data, reply: maskIdNumbers(parsed.data.reply) };
        return { data, usage: { inputTokens, outputTokens }, latencyMs: Date.now() - started, model: res.model };
      }
    }
    throw new AIUnavailableError("Output did not match the schema twice", "invalid_output");
  }

  async prefill(input: PrefillInput) {
    const started = Date.now();
    const system = `You pre-fill a draft of an application form for a student. Use ONLY the JSON input. For each requested field you can fill, return its key, the value copied from the input, and the source path. Leave out fields you cannot fill; never guess. Split passport-style names "SURNAME GIVEN NAMES" into surname and givenNames. Dates as YYYY-MM-DD. Never output document or passport numbers.`;
    let res;
    try {
      res = await this.client.beta.messages.parse({
        model: this.model,
        max_tokens: 4000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low", format: betaZodOutputFormat(prefillOutputSchema) },
        system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
        messages: [{ role: "user", content: [{ type: "text", text: maskIdNumbers(JSON.stringify(input)) }] }],
      });
    } catch (err) {
      if (err instanceof Anthropic.APIError) throw new AIUnavailableError(`Anthropic API ${err.status}: ${err.message}`, "api_error");
      throw new AIUnavailableError(String(err), "api_error");
    }
    if (res.stop_reason === "refusal") throw new AIUnavailableError("Model declined", "refusal");
    const parsed = prefillOutputSchema.safeParse(res.parsed_output);
    if (!parsed.success) throw new AIUnavailableError("Invalid pre-fill output", "invalid_output");
    const data: PrefillOutput = {};
    for (const f of parsed.data.fields) if (input.fields.includes(f.key)) data[f.key] = { value: maskIdNumbers(f.value), source: f.source };
    const u = res.usage;
    return {
      data,
      usage: { inputTokens: u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0), outputTokens: u.output_tokens },
      latencyMs: Date.now() - started,
      model: res.model,
    };
  }

  async rankPrograms(input: RankingInput) {
    const started = Date.now();
    const system = `You rank university programs in Austria for a prospective student. Use ONLY the JSON input: the student's suggested fields (best first), preferences and the candidate programs. Return every candidate once, best fit first, each with one short sentence in the language "${input.locale}" explaining the fit. Mention only facts from the input. No promises about admission, no legal or visa advice.`;
    const ids = new Set(input.programs.map((p) => p.id));
    // Spec 9: validate with zod, retry once on invalid output, then give up (caller falls back).
    for (let attempt = 0; attempt < 2; attempt++) {
      let res;
      try {
        res = await this.client.beta.messages.parse({
          model: this.model,
          max_tokens: 3000,
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          output_config: { effort: "low", format: betaZodOutputFormat(rankingOutputSchema) },
          system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
          messages: [{ role: "user", content: [{ type: "text", text: JSON.stringify(input) }] }],
        });
      } catch (err) {
        if (err instanceof Anthropic.APIError) throw new AIUnavailableError(`Anthropic API ${err.status}: ${err.message}`, "api_error");
        throw new AIUnavailableError(String(err), "api_error");
      }
      if (res.stop_reason === "refusal") throw new AIUnavailableError("Model declined", "refusal");
      const parsed = rankingOutputSchema.safeParse(res.parsed_output);
      if (!parsed.success) continue;
      const seen = new Set<string>();
      const data = parsed.data.ranking.filter((r) => ids.has(r.programId) && !seen.has(r.programId) && seen.add(r.programId)).map((r) => ({ programId: r.programId, reason: r.reason.slice(0, 300) }));
      const u = res.usage;
      return {
        data,
        usage: { inputTokens: u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0), outputTokens: u.output_tokens },
        latencyMs: Date.now() - started,
        model: res.model,
      };
    }
    throw new AIUnavailableError("Invalid ranking output", "invalid_output");
  }
}

