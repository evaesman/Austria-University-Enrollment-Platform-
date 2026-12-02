"use server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/session";
import { getOrSetAnonId } from "@/lib/anon";
import { rateLimit } from "@/lib/rate-limit";
import { trackEvent } from "@/server/analytics/track";
import { answersSchema } from "./quiz";
import { saveQuizResult } from "./service";

const localeSchema = z.enum(["ru", "uk", "en", "de"]);

export async function quizStartedAction() {
  const anonId = await getOrSetAnonId();
  const user = await getCurrentUser();
  await trackEvent("quiz_started", { userId: user?.id, anonId });
}

export async function submitQuizAction(raw: { answers: unknown; locale: string }): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const parsed = answersSchema.safeParse(raw.answers);
  if (!parsed.success) return { ok: false, error: "incomplete" };
  const anonId = await getOrSetAnonId();
  if (!rateLimit(`quiz:${anonId}`, 10, 10 * 60_000).ok) return { ok: false, error: "rateLimited" };
  const user = await getCurrentUser();
  const r = await saveQuizResult(parsed.data, { userId: user?.id, anonId }, localeSchema.catch("en").parse(raw.locale));
  await trackEvent("quiz_completed", { userId: user?.id, anonId, props: { fields: r.suggestedFields } });
  return { ok: true, id: r.id };
}
