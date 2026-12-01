import type { ChecklistItem, DocumentStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { FORM_DEFS } from "@/server/forms/definitions";
import { getMissingDocumentItems } from "@/server/documents/queries";

/** Open items the student can act on (IN_REVIEW waits for the team, so it isn't a next step). */
const ACTIONABLE = new Set(["TODO", "IN_PROGRESS", "BLOCKED"]);

type NextStepItem = Pick<ChecklistItem, "id" | "status" | "dueAt" | "order" | "category" | "requiredDocumentType" | "ruleKey" | "createdAt">;

/**
 * The highest-priority open checklist item: blocked items first (something was returned), then
 * the earliest due date, then checklist order. Items without a date come after dated ones.
 */
export function pickNextStep<T extends NextStepItem>(items: T[]): T | null {
  const open = items.filter((i) => ACTIONABLE.has(i.status));
  open.sort((a, b) => {
    const blocked = Number(b.status === "BLOCKED") - Number(a.status === "BLOCKED");
    if (blocked) return blocked;
    const ad = a.dueAt?.getTime() ?? Number.POSITIVE_INFINITY;
    const bd = b.dueAt?.getTime() ?? Number.POSITIVE_INFINITY;
    if (ad !== bd) return ad - bd;
    if (a.order !== b.order) return a.order - b.order;
    return a.createdAt.getTime() - b.createdAt.getTime();
  });
  return open[0] ?? null;
}

export type NextAction = { kind: "upload" | "form" | "pay" | "book" | "open"; href: string };

/** Which button the Next step card shows for an item. */
export function nextAction(item: NextStepItem): NextAction {
  if (item.requiredDocumentType || item.category === "DOCUMENT") {
    return { kind: "upload", href: `/app/documents?type=${item.requiredDocumentType ?? "OTHER"}&item=${item.id}` };
  }
  const form = item.ruleKey ? FORM_DEFS.find((d) => d.ruleKeys.includes(item.ruleKey!)) : undefined;
  if (form || item.category === "FORM") return { kind: "form", href: form ? `/app/applications/${form.kind.toLowerCase()}` : "/app/applications" };
  if (item.category === "PAYMENT") return { kind: "pay", href: "/app/billing" };
  if (item.category === "APPOINTMENT") return { kind: "book", href: `/app/checklist#item-${item.id}` };
  return { kind: "open", href: `/app/checklist#item-${item.id}` };
}

/** Dot colours of the Documents card. */
export const DOC_BUCKET: Record<DocumentStatus, "green" | "amber" | "red"> = {
  APPROVED: "green",
  UPLOADED: "amber",
  AI_CHECKING: "amber",
  AI_FLAGGED: "amber",
  IN_HUMAN_REVIEW: "amber",
  RETURNED: "red",
};

/** Everything the student dashboard (S1) shows, from live data. */
export async function getDashboardData(caseId: string, studentId: string, now = new Date()) {
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const [items, deadlines, docs, missing, lastMessage, shortlist] = await Promise.all([
    db.checklistItem.findMany({ where: { caseId, deletedAt: null } }),
    db.deadline.findMany({ where: { caseId, deletedAt: null, dueAt: { gte: today } }, orderBy: { dueAt: "asc" }, take: 3 }),
    db.document.findMany({ where: { caseId, deletedAt: null }, select: { status: true, type: true } }),
    getMissingDocumentItems(caseId),
    db.message.findFirst({
      where: { conversation: { caseId }, isInternal: false, deletedAt: null, senderType: { not: "SYSTEM" } },
      orderBy: { createdAt: "desc" },
      select: { body: true, senderType: true, createdAt: true, sender: { select: { name: true } } },
    }),
    db.shortlist.findMany({
      where: { userId: studentId, deletedAt: null },
      orderBy: { createdAt: "asc" },
      include: { program: { include: { university: { select: { name: true } } } }, erasmusPartner: { select: { hostUniversityName: true, country: true } } },
    }),
  ]);
  const next = pickNextStep(items);
  const counts = { green: 0, amber: 0, red: 0 };
  for (const d of docs) counts[DOC_BUCKET[d.status]]++;
  // Required documents not uploaded yet (returned ones are already counted red).
  const uploaded = new Set(docs.map((d) => d.type));
  const missingCount = missing.filter((m) => !uploaded.has(m.requiredDocumentType!)).length;
  const active = items.filter((i) => i.status !== "NOT_APPLICABLE");
  return {
    next: next ? { item: next, action: nextAction(next) } : null,
    progress: { done: active.filter((i) => i.status === "DONE").length, total: active.length },
    deadlines,
    documents: { ...counts, missing: missingCount, total: docs.length },
    lastMessage,
    shortlist,
  };
}
