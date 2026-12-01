"use server";
import { z } from "zod";
import { requireUser } from "@/lib/session";
import type { FormData } from "./definitions";
import { markFormSubmitted, reviewForm, saveForm, submitFormForReview } from "./service";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string; missing?: string[] };

function fail(e: unknown): { ok: false; error: string } {
  const m = (e as Error).message ?? "";
  if (/Not allowed|Forbidden/.test(m)) return { ok: false, error: "forbidden" };
  if (/Locked|Not ready|Not approved/.test(m)) return { ok: false, error: "locked" };
  console.error("[forms]", e);
  return { ok: false, error: "failed" };
}

const values = z.record(z.string(), z.string().max(2000));

export async function saveFormAction(formId: string, raw: unknown): Promise<Result<{ data: FormData }>> {
  try {
    const user = await requireUser(["STUDENT"]);
    const f = await saveForm(user, z.string().parse(formId), values.parse(raw));
    return { ok: true, data: f.data as unknown as FormData };
  } catch (e) {
    return fail(e);
  }
}

export async function submitFormAction(formId: string, raw: unknown): Promise<Result> {
  try {
    const user = await requireUser(["STUDENT"]);
    await saveForm(user, z.string().parse(formId), values.parse(raw));
    const r = await submitFormForReview(user, formId);
    return r.ok ? { ok: true } : { ok: false, error: "missing", missing: r.missing };
  } catch (e) {
    return fail(e);
  }
}

export async function markSubmittedAction(formId: string): Promise<Result> {
  try {
    const user = await requireUser(["STUDENT"]);
    await markFormSubmitted(user, z.string().parse(formId));
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

const reviewSchema = z.object({
  formId: z.string(),
  decision: z.enum(["APPROVE", "RETURN"]),
  note: z.string().max(2000).nullish(),
  humanSeconds: z.number().int().min(0).max(86_400).optional(),
});

export async function reviewFormAction(raw: unknown): Promise<Result> {
  try {
    const user = await requireUser(["AGENT", "SENIOR_AGENT", "ADMIN"]);
    const input = reviewSchema.parse(raw);
    if (input.decision === "RETURN" && !input.note?.trim()) return { ok: false, error: "noteRequired" };
    await reviewForm(user, input.formId, input.decision, input.note?.trim() || null, input.humanSeconds);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
