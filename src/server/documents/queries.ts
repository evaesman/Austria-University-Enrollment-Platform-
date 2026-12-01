import { db } from "@/lib/db";
import type { Finding } from "./service";

export const documentInclude = {
  currentVersion: { include: { checks: { orderBy: { createdAt: "desc" as const }, include: { reviewer: { select: { name: true } } } } } },
} as const;

export async function getCaseDocuments(caseId: string) {
  return db.document.findMany({ where: { caseId, deletedAt: null }, include: documentInclude, orderBy: { createdAt: "asc" } });
}

export type CaseDocument = Awaited<ReturnType<typeof getCaseDocuments>>[number];

/** Latest AI and human checks of the current version. */
export function latestChecks(doc: CaseDocument) {
  const checks = doc.currentVersion?.checks ?? [];
  const ai = checks.find((c) => c.source === "AI") ?? null;
  const human = checks.find((c) => c.source === "HUMAN") ?? null;
  return { ai, human, aiFindings: ((ai?.findings as Finding[] | null) ?? []) as Finding[] };
}

/** Document checklist items that still need a file. */
export async function getMissingDocumentItems(caseId: string) {
  const [items, docs] = await Promise.all([
    db.checklistItem.findMany({
      where: { caseId, deletedAt: null, requiredDocumentType: { not: null }, status: { in: ["TODO", "IN_PROGRESS", "BLOCKED"] } },
      orderBy: [{ order: "asc" }, { createdAt: "asc" }],
    }),
    db.document.findMany({ where: { caseId, deletedAt: null }, select: { type: true, status: true } }),
  ]);
  const have = new Map(docs.map((d) => [d.type, d.status]));
  return items.filter((i) => {
    const s = have.get(i.requiredDocumentType!);
    return !s || s === "RETURNED";
  });
}
