import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { semesterStart } from "@/lib/semester";
import { evaluateRules, diffChecklist, diffSummary, type ChecklistDiff, type ExistingItem } from "./evaluate";
import type { Anchors, CaseFacts, ChecklistItemDraft, Condition, Produces, RuleInput } from "./types";

const DAY = 86_400_000;

export type CaseWithContext = Prisma.CaseGetPayload<{
  include: {
    student: { include: { profile: { include: { homeUniversity: true } } } };
    targetProgram: { include: { university: true } };
    targetErasmusPartner: true;
  };
}>;

export async function loadCaseContext(caseId: string): Promise<CaseWithContext> {
  return db.case.findUniqueOrThrow({
    where: { id: caseId },
    include: {
      student: { include: { profile: { include: { homeUniversity: true } } } },
      targetProgram: { include: { university: true } },
      targetErasmusPartner: true,
    },
  });
}

function ageAt(dob: Date | null | undefined, at: Date): number {
  if (!dob) return 0;
  let age = at.getUTCFullYear() - dob.getUTCFullYear();
  const m = at.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && at.getUTCDate() < dob.getUTCDate())) age--;
  return age;
}

/** Mobility Online deadlines at Uni Wien: main round 5 March (for the next winter/summer), second round 5 October (summer). */
export function mobilityOnlineDeadline(semester: string): Date {
  const m = /^(\d{4})([WS])$/.exec(semester)!;
  const year = Number(m[1]);
  return m[2] === "W" ? new Date(Date.UTC(year, 2, 5)) : new Date(Date.UTC(year - 1, 9, 5));
}

export async function hasNameMismatch(caseId: string): Promise<boolean> {
  const checks = await db.documentCheck.findMany({
    where: { version: { currentOf: { caseId, deletedAt: null } } },
    select: { findings: true },
  });
  const hasMismatch = checks.some((c) =>
    (c.findings as { code?: string }[] | null)?.some((f) => f.code === "NAME_MISMATCH"),
  );
  // Once flagged, the name-change item stays (it turns DONE when the certificate is approved).
  return hasMismatch;
}

export async function buildFacts(c: CaseWithContext, overrides: Partial<CaseFacts> = {}): Promise<CaseFacts> {
  const p = c.student.profile;
  const waiver = await db.configValue.findUnique({ where: { key: "UA_TUITION_WAIVER_ACTIVE" } });
  return {
    track: c.track,
    citizenship: (p?.citizenship ?? "RU") as CaseFacts["citizenship"],
    protectionStatus: p?.protectionStatus ?? "NONE",
    educationLevel: p?.educationLevel ?? "",
    yearsOfUniversityStudy: p?.yearsOfUniversityStudy ?? 0,
    targetDegree: c.targetProgram?.degree,
    programLanguage: c.targetProgram?.language,
    germanLevel: p?.germanLevel ?? undefined,
    englishLevel: p?.englishLevel ?? undefined,
    universityKey: c.targetProgram?.university.key,
    homeUniversityKey: p?.homeUniversity?.key,
    ageAtSemesterStart: ageAt(p?.dateOfBirth, semesterStart(c.targetSemester)),
    targetSemester: c.targetSemester,
    currentCountry: p?.currentCountry ?? undefined,
    nameMismatch: await hasNameMismatch(c.id),
    uaTuitionWaiverActive: waiver?.value === true,
    ...overrides,
  };
}

export function buildAnchors(c: Pick<CaseWithContext, "track" | "targetSemester" | "targetProgram" | "targetErasmusPartner">): Anchors {
  const sem = c.targetSemester;
  const start = semesterStart(sem);
  if (c.track === "B") {
    const mo = mobilityOnlineDeadline(sem);
    return {
      SEMESTER_START: start,
      APPLICATION_DEADLINE: mo,
      NOMINATION: new Date(mo.getTime() + 45 * DAY),
      HOST_DEADLINE: c.targetErasmusPartner?.hostDeadline ?? null,
    };
  }
  const windows = (c.targetProgram?.applicationWindows ?? {}) as Record<string, { end?: string; admissionEnd?: string }>;
  const w = windows[sem];
  return {
    SEMESTER_START: start,
    APPLICATION_DEADLINE: w?.end ? new Date(`${w.end}T23:59:00Z`) : null,
    ADMISSION: w?.admissionEnd ? new Date(`${w.admissionEnd}T23:59:00Z`) : null,
  };
}

export async function interpolationValues(): Promise<Record<string, string | number>> {
  const rows = await db.configValue.findMany({
    where: { key: { in: ["tuition.nonEu.semester", "oeh.fee.semester", "insurance.oegk.monthly", "erasmus.grant.monthly", "permit.fee"] } },
  });
  const v = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const grant = (v["erasmus.grant.monthly"] as { min?: number; max?: number } | undefined) ?? {};
  const money = (n: unknown) => (typeof n === "number" ? n.toFixed(2).replace(/\.00$/, "") : String(n ?? ""));
  return {
    tuition: money(v["tuition.nonEu.semester"]),
    oehFee: money(v["oeh.fee.semester"]),
    insurance: money(v["insurance.oegk.monthly"]),
    permitFee: money(v["permit.fee"]),
    grantMin: grant.min ?? "",
    grantMax: grant.max ?? "",
  };
}

export function toRuleInput(r: {
  id: string; key: string; version: number; track: "A" | "B"; title: unknown; description: unknown;
  conditions: unknown; produces: unknown; sourceUrl: string; sourceName: string; verify: boolean;
}): RuleInput {
  return {
    id: r.id,
    key: r.key,
    version: r.version,
    track: r.track,
    title: r.title as RuleInput["title"],
    description: r.description as RuleInput["description"],
    conditions: r.conditions as Condition,
    produces: r.produces as Produces,
    sourceUrl: r.sourceUrl,
    sourceName: r.sourceName,
    verify: r.verify,
  };
}

export async function publishedRules(track?: "A" | "B"): Promise<RuleInput[]> {
  const rows = await db.rule.findMany({ where: { status: "PUBLISHED", ...(track ? { track } : {}) } });
  return rows.map(toRuleInput);
}

async function existingItems(caseId: string): Promise<ExistingItem[]> {
  const [items, docs] = await Promise.all([
    db.checklistItem.findMany({ where: { caseId, deletedAt: null } }),
    db.document.findMany({ where: { caseId, deletedAt: null }, select: { type: true } }),
  ]);
  const docTypes = new Set(docs.map((d) => d.type));
  return items.map((i) => ({
    id: i.id,
    ruleKey: i.ruleKey,
    ruleVersion: i.ruleVersion,
    status: i.status,
    hasDocuments: !!i.requiredDocumentType && docTypes.has(i.requiredDocumentType),
    isCustom: i.isCustom,
    dueAt: i.dueAt,
    title: i.title,
    instructions: i.instructions,
    category: i.category,
    requiredDocumentType: i.requiredDocumentType,
  }));
}

export type ApplyResult = { diff: ChecklistDiff; summary: ReturnType<typeof diffSummary> };

/**
 * Evaluate published rules for a case and (unless dryRun) apply the diff.
 * `rulesOverride` lets the rules office preview a draft rule's impact.
 */
export async function applyRulesToCase(
  caseId: string,
  opts: {
    dryRun?: boolean;
    factOverrides?: Partial<CaseFacts>;
    /** Evaluate against a modified copy of the case (profile change previews). */
    mutate?: (c: CaseWithContext) => CaseWithContext | Promise<CaseWithContext>;
    rulesOverride?: RuleInput[];
    actorId?: string | null;
    reason?: string;
  } = {},
): Promise<ApplyResult> {
  const base = await loadCaseContext(caseId);
  const c = opts.mutate ? await opts.mutate(base) : base;
  const facts = await buildFacts(c, opts.factOverrides);
  const rules = opts.rulesOverride ?? (await publishedRules(c.track));
  const drafts = evaluateRules(facts, rules, { anchors: buildAnchors(c), bufferDays: c.bufferDays, values: await interpolationValues() });
  const diff = diffChecklist(await existingItems(caseId), drafts);
  const summary = diffSummary(diff);
  if (opts.dryRun || summary.isEmpty) return { diff, summary };
  await persistDiff(caseId, diff, c.bufferDays);
  await db.caseEvent.create({
    data: { caseId, actorId: opts.actorId ?? null, kind: "RULES_APPLIED", payload: { reason: opts.reason ?? "profile", added: summary.added, removed: summary.removed, changed: summary.changed } },
  });
  return { diff, summary };
}

function itemData(d: ChecklistItemDraft) {
  return {
    ruleId: d.ruleId ?? null,
    ruleKey: d.ruleKey,
    ruleVersion: d.ruleVersion,
    title: d.title,
    instructions: d.instructions,
    category: d.category,
    requiredDocumentType: d.requiredDocumentType,
    dueAt: d.dueAt,
    order: d.order,
    sourceUrl: d.sourceUrl,
  };
}

async function persistDiff(caseId: string, diff: ChecklistDiff, bufferDays: number) {
  const now = new Date();
  await db.$transaction(async (tx) => {
    for (const d of diff.added) {
      const item = await tx.checklistItem.create({ data: { caseId, ...itemData(d), status: "TODO" } });
      if (d.deadline && d.officialDueAt) {
        await tx.deadline.create({ data: { caseId, title: d.title, dueAt: d.officialDueAt, bufferDays, source: "RULE", relatedChecklistItemId: item.id } });
      }
    }
    for (const { existing, draft } of diff.changed) {
      await tx.checklistItem.update({
        where: { id: existing.id },
        data: { ...itemData(draft), ...(existing.status === "NOT_APPLICABLE" ? { status: "TODO", note: null } : {}) },
      });
      await tx.deadline.updateMany({ where: { relatedChecklistItemId: existing.id, deletedAt: null }, data: { deletedAt: now } });
      if (draft.deadline && draft.officialDueAt) {
        await tx.deadline.create({ data: { caseId, title: draft.title, dueAt: draft.officialDueAt, bufferDays, source: "RULE", relatedChecklistItemId: existing.id } });
      }
    }
    for (const e of diff.removed) {
      await tx.checklistItem.update({ where: { id: e.id }, data: { deletedAt: now } });
      await tx.deadline.updateMany({ where: { relatedChecklistItemId: e.id, deletedAt: null }, data: { deletedAt: now } });
    }
    for (const e of diff.markedNotApplicable) {
      await tx.checklistItem.update({
        where: { id: e.id },
        data: { status: "NOT_APPLICABLE", note: `auto:${now.toISOString().slice(0, 10)}` /* rendered as a localized "no longer needed" note */ },
      });
      await tx.deadline.updateMany({ where: { relatedChecklistItemId: e.id, deletedAt: null }, data: { deletedAt: now } });
    }
  });
}

/** Serializable diff for UI previews. */
export function serializeDiff(diff: ChecklistDiff, locale: string) {
  const t = (v: unknown) => {
    const o = (v ?? {}) as Record<string, string>;
    return o[locale] ?? o.en ?? "";
  };
  return {
    added: diff.added.map((d) => t(d.title)),
    removed: [...diff.removed, ...diff.markedNotApplicable].map((e) => t(e.title)),
    changed: diff.changed.map((c) => t(c.draft.title)),
  };
}

/** Evaluate a case against an explicit rule set (rules office preview). Returns the would-be checklist. */
export async function evaluateCaseWithRules(caseId: string, rules: RuleInput[]): Promise<ChecklistItemDraft[]> {
  const c = await loadCaseContext(caseId);
  const facts = await buildFacts(c);
  return evaluateRules(facts, rules, { anchors: buildAnchors(c), bufferDays: c.bufferDays, values: await interpolationValues() });
}
