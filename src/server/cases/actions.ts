"use server";
import { z } from "zod";
import { CaseStage } from "@prisma/client";
import { requireUser } from "@/lib/session";
import { can } from "@/lib/permissions";
import { db } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { moveStage } from "./stage";
import { assignCases, closeException, deleteView, markException, saveView } from "./manage";
import { parseQueueFilter } from "./office-cases";

/** Staff stage control on the case overview (any direction, with an optional reason). */
export async function setStageAction(raw: unknown): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser(["AGENT", "SENIOR_AGENT", "ADMIN"]);
  const { caseId, stage, reason } = z.object({ caseId: z.string(), stage: z.nativeEnum(CaseStage), reason: z.string().max(200).optional() }).parse(raw);
  const c = await db.case.findUnique({ where: { id: caseId }, select: { studentId: true, assignedAgentId: true, deletedAt: true } });
  if (!c || c.deletedAt || !can(user, "case:update", c)) return { ok: false, error: "forbidden" };
  const moved = await moveStage(caseId, stage, user, { reason });
  return { ok: moved };
}

type Result = { ok: true } | { ok: false; error: string };

export async function assignCasesAction(raw: unknown): Promise<Result & { changed?: number }> {
  const user = await requireUser(["SENIOR_AGENT", "ADMIN"]);
  const parsed = z.object({ caseIds: z.array(z.string()).min(1).max(200), agentId: z.string().nullable() }).safeParse(raw);
  if (!parsed.success) return { ok: false, error: "invalid" };
  try {
    const changed = await assignCases(user, parsed.data.caseIds, parsed.data.agentId);
    revalidatePath("/[locale]/office", "layout");
    return { ok: true, changed };
  } catch {
    return { ok: false, error: "forbidden" };
  }
}

export async function markExceptionAction(raw: unknown): Promise<Result> {
  const user = await requireUser(["AGENT", "SENIOR_AGENT", "ADMIN"]);
  const parsed = z.object({ caseId: z.string(), reason: z.string().trim().min(3).max(500) }).safeParse(raw);
  if (!parsed.success) return { ok: false, error: "reasonRequired" };
  try {
    await markException(user, parsed.data.caseId, parsed.data.reason);
  } catch {
    return { ok: false, error: "forbidden" };
  }
  revalidatePath("/[locale]/office", "layout");
  return { ok: true };
}

export async function closeExceptionAction(raw: unknown): Promise<Result> {
  const user = await requireUser(["SENIOR_AGENT", "ADMIN"]);
  const parsed = z.object({ caseId: z.string(), note: z.string().trim().min(3).max(500), returnToFlow: z.boolean() }).safeParse(raw);
  if (!parsed.success) return { ok: false, error: "noteRequired" };
  try {
    await closeException(user, parsed.data.caseId, parsed.data);
  } catch {
    return { ok: false, error: "forbidden" };
  }
  revalidatePath("/[locale]/office", "layout");
  return { ok: true };
}

export async function saveViewAction(raw: unknown): Promise<Result> {
  const user = await requireUser(["AGENT", "SENIOR_AGENT", "ADMIN"]);
  const parsed = z.object({ name: z.string().trim().min(1).max(40), query: z.record(z.string(), z.unknown()) }).safeParse(raw);
  if (!parsed.success) return { ok: false, error: "nameRequired" };
  try {
    await saveView(user, parsed.data.name, parseQueueFilter(parsed.data.query));
  } catch {
    return { ok: false, error: "tooMany" };
  }
  revalidatePath("/[locale]/office/cases", "page");
  return { ok: true };
}

export async function deleteViewAction(id: string): Promise<Result> {
  const user = await requireUser(["AGENT", "SENIOR_AGENT", "ADMIN"]);
  await deleteView(user, z.string().parse(id));
  revalidatePath("/[locale]/office/cases", "page");
  return { ok: true };
}
