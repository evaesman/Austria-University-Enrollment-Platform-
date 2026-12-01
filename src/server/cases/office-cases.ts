import { CaseStage, HandlerMode, type Prisma } from "@prisma/client";
import { z } from "zod";
import { nextDeadline, riskScore } from "./risk";
import { db } from "@/lib/db";
import { can, type Actor } from "@/lib/permissions";

/** Cases this staff member may see: everything for seniors/admins, assigned cases for agents. */
export function visibleCasesWhere(user: Actor): Prisma.CaseWhereInput {
  const base: Prisma.CaseWhereInput = { deletedAt: null };
  return can(user, "cases:all") ? base : { ...base, assignedAgentId: user.id };
}

export const REVIEW_STATUSES = ["AI_FLAGGED", "IN_HUMAN_REVIEW"] as const;

export const QUEUE_SORTS = ["risk", "deadline", "updated", "student"] as const;
export type QueueSort = (typeof QUEUE_SORTS)[number];

/** Filters of the case queue (O1). Also what a saved view stores. */
export const queueFilterSchema = z.object({
  review: z.literal("1").optional(),
  track: z.enum(["A", "B"]).optional(),
  stage: z.nativeEnum(CaseStage).optional(),
  mode: z.nativeEnum(HandlerMode).optional(),
  exceptions: z.literal("1").optional(),
  /** "me", "none" or an agent id (seniors and admins). */
  agent: z.string().max(40).optional(),
  q: z.string().trim().max(80).optional(),
  sort: z.enum(QUEUE_SORTS).optional(),
});
export type QueueFilter = z.infer<typeof queueFilterSchema>;

/** Keep only known, valid filter values (search params, saved views). */
export function parseQueueFilter(raw: Record<string, unknown>): QueueFilter {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(queueFilterSchema.shape)) {
    const r = v.safeParse(raw[k] === "" ? undefined : raw[k]);
    if (r.success && r.data !== undefined) out[k] = r.data;
  }
  return out as QueueFilter;
}

export async function listOfficeCases(user: Actor, f: QueueFilter = {}, now = new Date()) {
  const where: Prisma.CaseWhereInput = {
    ...visibleCasesWhere(user),
    ...(f.track ? { track: f.track } : {}),
    ...(f.stage ? { stage: f.stage } : {}),
    ...(f.mode ? { handlerMode: f.mode } : {}),
    ...(f.exceptions ? { isException: true } : {}),
    ...(f.review ? { documents: { some: { deletedAt: null, status: { in: [...REVIEW_STATUSES] } } } } : {}),
    ...(f.q ? { student: { OR: [{ name: { contains: f.q, mode: "insensitive" } }, { email: { contains: f.q, mode: "insensitive" } }] } } : {}),
  };
  if (f.agent && can(user, "cases:all")) {
    where.assignedAgentId = f.agent === "me" ? user.id : f.agent === "none" ? null : f.agent;
  }
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const rows = await db.case.findMany({
    where,
    include: {
      student: { select: { name: true, email: true } },
      assignedAgent: { select: { id: true, name: true } },
      targetProgram: { select: { name: true, university: { select: { name: true, key: true } } } },
      targetErasmusPartner: { select: { hostUniversityName: true } },
      conversation: { select: { unreadForAgent: true, escalated: true } },
      deadlines: { where: { deletedAt: null, dueAt: { gte: today } }, select: { dueAt: true, title: true }, orderBy: { dueAt: "asc" } },
      checklist: { where: { deletedAt: null, status: { in: ["TODO", "IN_PROGRESS", "BLOCKED"] } }, select: { status: true, dueAt: true } },
      _count: {
        select: {
          documents: { where: { deletedAt: null, status: { in: [...REVIEW_STATUSES] } } },
        },
      },
    },
    orderBy: { updatedAt: "desc" },
    take: 500,
  });
  const flagged = await db.document.groupBy({
    by: ["caseId"],
    where: { caseId: { in: rows.map((r) => r.id) }, deletedAt: null, status: "AI_FLAGGED" },
    _count: { _all: true },
  });
  const flags = new Map(flagged.map((g) => [g.caseId, g._count._all]));
  const list = rows.map(({ deadlines, checklist, ...c }) => ({
    ...c,
    nextDeadline: nextDeadline(deadlines, now),
    risk: riskScore({ deadlines, items: checklist }, now),
    aiFlags: flags.get(c.id) ?? 0,
    unread: c.conversation?.unreadForAgent ?? 0,
    escalated: c.conversation?.escalated ?? false,
  }));
  return sortQueue(list, f.sort ?? "risk");
}

type Sortable = { risk: number | null; nextDeadline: { dueAt: Date } | null; updatedAt: Date; isException: boolean; student: { name: string; email: string } };

/** Exceptions first, then the chosen order. Cases without a score or deadline go last. */
export function sortQueue<T extends Sortable>(list: T[], sort: QueueSort): T[] {
  const last = Number.POSITIVE_INFINITY;
  const key = (c: T): number | string => {
    switch (sort) {
      case "risk": return c.risk ?? last;
      case "deadline": return c.nextDeadline?.dueAt.getTime() ?? last;
      case "updated": return -c.updatedAt.getTime();
      case "student": return (c.student.name || c.student.email).toLocaleLowerCase();
    }
  };
  return [...list].sort((a, b) => {
    if (a.isException !== b.isException) return a.isException ? -1 : 1;
    const ka = key(a), kb = key(b);
    if (ka < kb) return -1;
    if (ka > kb) return 1;
    return b.updatedAt.getTime() - a.updatedAt.getTime();
  });
}

/** People a case can be assigned to. */
export function listAssignableAgents() {
  return db.user.findMany({ where: { role: { in: ["AGENT", "SENIOR_AGENT"] }, deletedAt: null }, select: { id: true, name: true, role: true }, orderBy: { name: "asc" } });
}

export async function getOfficeCase(user: Actor, id: string) {
  const c = await db.case.findUnique({
    where: { id },
    include: {
      student: { select: { id: true, name: true, email: true, locale: true, profile: { include: { homeUniversity: { select: { name: true } } } } } },
      assignedAgent: { select: { name: true } },
      package: { select: { tier: true, name: true } },
      targetProgram: { include: { university: true } },
      targetErasmusPartner: true,
    },
  });
  if (!c || c.deletedAt || !can(user, "case:read", { studentId: c.studentId, assignedAgentId: c.assignedAgentId })) return null;
  return c;
}
