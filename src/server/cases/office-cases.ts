import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { can, type Actor } from "@/lib/permissions";

/** Cases this staff member may see: everything for seniors/admins, assigned cases for agents. */
export function visibleCasesWhere(user: Actor): Prisma.CaseWhereInput {
  const base: Prisma.CaseWhereInput = { deletedAt: null };
  return can(user, "cases:all") ? base : { ...base, assignedAgentId: user.id };
}

export const REVIEW_STATUSES = ["AI_FLAGGED", "IN_HUMAN_REVIEW"] as const;

export async function listOfficeCases(user: Actor, opts: { needsReview?: boolean; track?: "A" | "B" } = {}) {
  return db.case.findMany({
    where: {
      ...visibleCasesWhere(user),
      ...(opts.track ? { track: opts.track } : {}),
      ...(opts.needsReview ? { documents: { some: { deletedAt: null, status: { in: [...REVIEW_STATUSES] } } } } : {}),
    },
    include: {
      student: { select: { name: true, email: true } },
      assignedAgent: { select: { name: true } },
      targetProgram: { select: { name: true, university: { select: { name: true, key: true } } } },
      targetErasmusPartner: { select: { hostUniversityName: true } },
      _count: { select: { documents: { where: { deletedAt: null, status: { in: [...REVIEW_STATUSES] } } } } },
    },
    orderBy: [{ isException: "desc" }, { updatedAt: "desc" }],
    take: 200,
  });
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
