import { db } from "@/lib/db";
import { tr } from "@/lib/utils";
import type { ChatContextData, ChatSource } from "@/providers/ai";

const iso = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);
const OPEN_STATUSES = ["TODO", "IN_PROGRESS", "BLOCKED", "IN_REVIEW"] as const;

/**
 * Retrieval for the chat AI (section 7.4): this student's case only. No document numbers,
 * no contact details, nothing about other students. Rules are the published rules that
 * produced this case's checklist items (i.e. the rules matching the case).
 */
export async function buildChatContext(caseId: string, locale: string): Promise<ChatContextData> {
  const c = await db.case.findUniqueOrThrow({
    where: { id: caseId },
    include: {
      student: { select: { name: true, profile: { select: { citizenship: true, protectionStatus: true, educationLevel: true } } } },
      package: { select: { tier: true } },
      targetProgram: { include: { university: { select: { name: true } } } },
      targetErasmusPartner: { select: { hostUniversityName: true } },
      assignedAgent: { select: { name: true } },
    },
  });
  const [items, deadlines, documents] = await Promise.all([
    db.checklistItem.findMany({
      where: { caseId, deletedAt: null, status: { not: "NOT_APPLICABLE" } },
      orderBy: [{ order: "asc" }, { createdAt: "asc" }],
      include: { rule: { select: { key: true, title: true, description: true, lastCheckedAt: true, sourceUrl: true, status: true } } },
    }),
    db.deadline.findMany({ where: { caseId, deletedAt: null }, orderBy: { dueAt: "asc" } }),
    db.document.findMany({
      where: { caseId, deletedAt: null },
      include: { currentVersion: { include: { checks: { orderBy: { createdAt: "desc" }, take: 1 } } } },
    }),
  ]);
  const guides = await db.guideArticle.findMany({
    where: { locale: locale as never, isDraft: false, OR: [{ track: null }, { track: c.track }] },
    select: { slug: true, title: true, summary: true, lastCheckedAt: true },
    take: 20,
  });

  const sources: ChatSource[] = [];
  const rules = new Map<string, ChatContextData["rules"][number]>();
  for (const i of items) {
    if (i.rule && i.rule.status === "PUBLISHED" && !rules.has(i.rule.key)) {
      const sourceId = `rule:${i.rule.key}`;
      rules.set(i.rule.key, {
        sourceId,
        title: tr(i.rule.title, locale),
        checkedAt: iso(i.rule.lastCheckedAt)!,
        sourceUrl: i.rule.sourceUrl,
        summary: tr(i.rule.description, locale).slice(0, 600),
      });
      sources.push({ id: sourceId, kind: "rule", label: tr(i.rule.title, locale), checkedAt: iso(i.rule.lastCheckedAt), url: i.rule.sourceUrl });
    }
  }
  const checklist = items
    .filter((i) => (OPEN_STATUSES as readonly string[]).includes(i.status) || i.status === "DONE")
    .map((i) => {
      const sourceId = `item:${i.id}`;
      sources.push({ id: sourceId, kind: "checklist", label: tr(i.title, locale), checkedAt: i.rule ? iso(i.rule.lastCheckedAt) : null, url: "/app/checklist" });
      return { sourceId, title: tr(i.title, locale), status: i.status, category: i.category, dueAt: iso(i.dueAt) };
    });
  const deadlineList = [
    ...deadlines.map((d) => ({ sourceId: `deadline:${d.id}`, title: tr(d.title, locale), dueAt: iso(d.dueAt)! })),
    ...items
      .filter((i) => i.dueAt && (OPEN_STATUSES as readonly string[]).includes(i.status) && !deadlines.some((d) => d.relatedChecklistItemId === i.id))
      .map((i) => ({ sourceId: `item:${i.id}`, title: tr(i.title, locale), dueAt: iso(i.dueAt)! })),
  ].sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  for (const d of deadlines) sources.push({ id: `deadline:${d.id}`, kind: "deadline", label: tr(d.title, locale), url: "/app/checklist" });

  const docs = documents.map((d) => {
    const findings = (d.currentVersion?.checks[0]?.findings as { code?: string }[] | null) ?? [];
    const sourceId = `doc:${d.id}`;
    sources.push({ id: sourceId, kind: "document", label: d.type, url: `/app/documents/${d.id}` });
    return { sourceId, type: d.type, status: d.status, findings: findings.map((f) => f.code ?? "").filter(Boolean), reviewNote: d.reviewNote };
  });
  const guideList = guides.map((g) => {
    const sourceId = `guide:${g.slug}`;
    sources.push({ id: sourceId, kind: "guide", label: g.title, checkedAt: iso(g.lastCheckedAt), url: `/guides/${g.slug}` });
    return { sourceId, title: g.title, summary: g.summary ?? "" };
  });

  const target = c.targetProgram ? `${tr(c.targetProgram.name, locale)}, ${c.targetProgram.university.name}` : (c.targetErasmusPartner?.hostUniversityName ?? null);
  return {
    locale,
    student: {
      firstName: c.student.name.split(" ")[0] ?? "",
      citizenship: c.student.profile?.citizenship ?? null,
      protectionStatus: c.student.profile?.protectionStatus ?? null,
      educationLevel: c.student.profile?.educationLevel ?? null,
    },
    case: { track: c.track, stage: c.stage, target, semester: c.targetSemester, packageTier: c.package?.tier ?? null, agentName: c.assignedAgent?.name ?? null },
    checklist,
    deadlines: deadlineList,
    documents: docs,
    rules: [...rules.values()],
    guides: guideList,
    sources,
  };
}
