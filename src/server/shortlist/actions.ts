"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/session";
import { addToShortlist, previewTarget, removeFromShortlist, setTarget } from "./service";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

async function student() {
  const user = await getCurrentUser();
  return user && user.role === "STUDENT" ? user : null;
}

function fail(e: unknown): { ok: false; error: string } {
  const m = (e as Error).message;
  return { ok: false, error: ["full", "notFound", "wrongTrack"].includes(m) ? m : "unknown" };
}

/** "Save to shortlist". Visitors get `signIn` back and are sent to sign in first (the action is remembered in the URL). */
export async function saveToShortlistAction(raw: { programId?: string; partnerId?: string }): Promise<Result> {
  const user = await student();
  if (!user) return { ok: false, error: "signIn" };
  try {
    const t = z.object({ programId: z.string().optional(), partnerId: z.string().optional() }).parse(raw);
    await addToShortlist(user.id, t);
    revalidatePath("/[locale]/app", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function removeFromShortlistAction(id: string): Promise<Result> {
  const user = await student();
  if (!user) return { ok: false, error: "signIn" };
  await removeFromShortlist(user.id, z.string().parse(id));
  revalidatePath("/[locale]/app", "layout");
  return { ok: true };
}

type Summary = { added: number; removed: number; changed: number; isEmpty: boolean };
type DiffView = Awaited<ReturnType<typeof previewTarget>>["diff"];

export async function previewTargetAction(id: string, locale: string): Promise<Result<{ summary: Summary; diff: DiffView }>> {
  const user = await student();
  if (!user) return { ok: false, error: "signIn" };
  try {
    const r = await previewTarget(user.id, z.string().parse(id), locale);
    return { ok: true, summary: r.summary, diff: r.diff };
  } catch (e) {
    return fail(e);
  }
}

export async function setTargetAction(id: string): Promise<Result<{ summary: Summary }>> {
  const user = await student();
  if (!user) return { ok: false, error: "signIn" };
  try {
    const r = await setTarget(user.id, z.string().parse(id));
    revalidatePath("/[locale]/app", "layout");
    return { ok: true, summary: r.summary };
  } catch (e) {
    return fail(e);
  }
}
