"use server";
import { z } from "zod";
import { CaseStage } from "@prisma/client";
import { requireUser } from "@/lib/session";
import { can } from "@/lib/permissions";
import { db } from "@/lib/db";
import { moveStage } from "./stage";

/** Staff stage control on the case overview (any direction, with an optional reason). */
export async function setStageAction(raw: unknown): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser(["AGENT", "SENIOR_AGENT", "ADMIN"]);
  const { caseId, stage, reason } = z.object({ caseId: z.string(), stage: z.nativeEnum(CaseStage), reason: z.string().max(200).optional() }).parse(raw);
  const c = await db.case.findUnique({ where: { id: caseId }, select: { studentId: true, assignedAgentId: true, deletedAt: true } });
  if (!c || c.deletedAt || !can(user, "case:update", c)) return { ok: false, error: "forbidden" };
  const moved = await moveStage(caseId, stage, user, { reason });
  return { ok: moved };
}
