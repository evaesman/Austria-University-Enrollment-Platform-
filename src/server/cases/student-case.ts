import { cache } from "react";
import { db } from "@/lib/db";

/** The student's active case (one active case per student in the MVP). */
export const getStudentCase = cache(async (studentId: string) => {
  return db.case.findFirst({
    where: { studentId, deletedAt: null },
    orderBy: { createdAt: "desc" },
    include: {
      package: true,
      targetProgram: { include: { university: true } },
      targetErasmusPartner: true,
      assignedAgent: { select: { id: true, name: true, agentProfile: true, lastSeenAt: true } },
      conversation: true,
    },
  });
});

/** Badge counts for the student sidebar / tab bar. */
export async function getStudentBadges(caseId: string | undefined) {
  if (!caseId) return { chat: 0, documents: 0, requests: 0, checklist: false };
  const [conv, docs, reqs, blocked] = await Promise.all([
    db.conversation.findUnique({ where: { caseId }, select: { unreadForStudent: true } }),
    db.document.count({ where: { caseId, deletedAt: null, status: { in: ["RETURNED", "AI_FLAGGED"] } } }),
    db.requestTicket.count({ where: { caseId, deletedAt: null, status: "WAITING_STUDENT" } }),
    db.checklistItem.count({ where: { caseId, deletedAt: null, status: "BLOCKED" } }),
  ]);
  return { chat: conv?.unreadForStudent ?? 0, documents: docs, requests: reqs, checklist: blocked > 0 };
}
