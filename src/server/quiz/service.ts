import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getAIProvider } from "@/providers/ai";
import { isFeatureEnabled } from "@/server/config/values";
import { tr } from "@/lib/utils";
import { matchPrograms, suggestedFields, type QuizAnswers, type ReasonCode } from "./quiz";

export type RankingEntry = { programId: string; reasons: ReasonCode[]; aiReason?: string };

export async function candidatePrograms() {
  const rows = await db.program.findMany({ include: { university: { select: { name: true, city: true } } } });
  return rows.map((p) => ({ id: p.id, field: p.field, degree: p.degree, language: p.language, germanRequired: p.germanRequired, city: p.university.city, name: p.name, university: p.university.name }));
}

/**
 * Save a finished quiz. Ranking is rule-based; when the `ai.program_ranking` flag is on, the AI
 * re-orders the same candidates and adds one-sentence reasons (logged as PROGRAM_RANKING). Any AI
 * failure keeps the rule-based ranking.
 */
export async function saveQuizResult(answers: QuizAnswers, who: { userId?: string | null; anonId?: string | null }, locale: "ru" | "uk" | "en" | "de") {
  const programs = await candidatePrograms();
  const fields = suggestedFields(answers);
  const matches = matchPrograms(answers, programs);
  let ranking: RankingEntry[] = matches.map((m) => ({ programId: m.programId, reasons: m.reasons }));

  if (matches.length && (await isFeatureEnabled("ai.program_ranking"))) {
    const provider = getAIProvider();
    const byId = new Map(programs.map((p) => [p.id, p]));
    const input = {
      locale,
      fields,
      preferences: Object.fromEntries(["level", "language", "german", "budget", "city"].map((k) => [k, String(answers[k] ?? "")])),
      programs: matches.map((m) => {
        const p = byId.get(m.programId)!;
        return { id: p.id, name: tr(p.name, "en"), university: p.university, city: p.city, field: p.field, language: p.language, germanRequired: p.germanRequired };
      }),
    };
    const log: Prisma.AiStepLogUncheckedCreateInput = { step: "PROGRAM_RANKING", provider: provider.name, model: provider.model, meta: { candidates: matches.length } };
    try {
      const res = await provider.rankPrograms(input);
      const ai = new Map(res.data.map((r, i) => [r.programId, { reason: r.reason, i }]));
      ranking = ranking
        .map((r) => ({ ...r, aiReason: ai.get(r.programId)?.reason }))
        .sort((a, b) => (ai.get(a.programId)?.i ?? 99) - (ai.get(b.programId)?.i ?? 99));
      // Shown to the visitor without review: counts as accepted as is.
      await db.aiStepLog.create({ data: { ...log, model: res.model, inputTokens: res.usage.inputTokens, outputTokens: res.usage.outputTokens, latencyMs: res.latencyMs, outcome: "ACCEPTED_AS_IS" } });
    } catch (e) {
      console.error("[quiz] AI ranking failed", (e as Error).message);
      await db.aiStepLog.create({ data: { ...log, outcome: "ESCALATED", meta: { candidates: matches.length, error: "ai_unavailable" } } });
    }
  }

  return db.quizResult.create({
    data: {
      userId: who.userId ?? null,
      anonId: who.anonId ?? null,
      answers: answers as Prisma.InputJsonValue,
      suggestedFields: fields,
      ranking: ranking as unknown as Prisma.InputJsonValue,
    },
  });
}

/** A visitor may see a result that belongs to their anon cookie or their account. */
export async function quizResultFor(id: string, who: { userId?: string | null; anonId?: string | null }) {
  const r = await db.quizResult.findUnique({ where: { id } });
  if (!r) return null;
  if ((who.userId && r.userId === who.userId) || (who.anonId && r.anonId === who.anonId)) return r;
  return null;
}

export function latestQuizResult(userId: string) {
  return db.quizResult.findFirst({ where: { userId }, orderBy: { createdAt: "desc" } });
}
