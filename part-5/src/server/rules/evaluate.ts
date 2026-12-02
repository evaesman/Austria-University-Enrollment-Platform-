import type { Anchors, CaseFacts, ChecklistItemDraft, Condition, Localized, RuleInput } from "./types";

const DAY = 86_400_000;

/** Evaluate one condition against the facts. Unknown/missing facts never match except with `exists`/`neq`. */
export function evaluateCondition(c: Condition, facts: CaseFacts): boolean {
  if ("all" in c) return c.all.every((x) => evaluateCondition(x, facts));
  if ("any" in c) return c.any.some((x) => evaluateCondition(x, facts));
  if ("not" in c) return !evaluateCondition(c.not, facts);
  const actual = (facts as Record<string, unknown>)[c.fact];
  switch (c.op) {
    case "exists":
      return c.value === false ? actual == null || actual === "" : actual != null && actual !== "";
    case "eq":
      return actual === c.value;
    case "neq":
      return actual !== c.value;
    case "in":
      return Array.isArray(c.value) && c.value.includes(actual as never);
    case "gte":
      return typeof actual === "number" && typeof c.value === "number" && actual >= c.value;
    case "lte":
      return typeof actual === "number" && typeof c.value === "number" && actual <= c.value;
  }
}

/** Replace {{key}} placeholders with values (config values such as tuition amounts). */
export function interpolate(text: Localized, values: Record<string, string | number>): Localized {
  const out: Localized = {};
  for (const [loc, s] of Object.entries(text)) {
    out[loc as keyof Localized] = (s ?? "").replace(/\{\{\s*([\w.]+)\s*\}\}/g, (m, k: string) =>
      values[k] != null ? String(values[k]) : m,
    );
  }
  return out;
}

/**
 * Pure function: which checklist items does this case need?
 * dueAt = anchor + offsetDays − bufferDays; officialDueAt = anchor + offsetDays.
 */
export function evaluateRules(
  facts: CaseFacts,
  rules: RuleInput[],
  opts: { anchors?: Anchors; bufferDays?: number; values?: Record<string, string | number> } = {},
): ChecklistItemDraft[] {
  const { anchors = {}, bufferDays = 0, values = {} } = opts;
  const drafts: ChecklistItemDraft[] = [];
  for (const rule of rules) {
    if (rule.track !== facts.track) continue;
    if (!evaluateCondition(rule.conditions, facts)) continue;
    const p = rule.produces;
    let official: Date | null = null;
    if (p.due) {
      const anchor = anchors[p.due.relativeTo];
      if (anchor) official = new Date(anchor.getTime() + p.due.offsetDays * DAY);
    }
    drafts.push({
      ruleId: rule.id,
      ruleKey: rule.key,
      ruleVersion: rule.version,
      title: interpolate((p.title as Localized) ?? rule.title, values),
      instructions: interpolate((p.instructions as Localized) ?? rule.description, values),
      category: p.category,
      requiredDocumentType: p.requiredDocumentType ?? null,
      dueAt: official ? new Date(official.getTime() - bufferDays * DAY) : null,
      officialDueAt: official,
      order: p.order ?? 100,
      sourceUrl: rule.sourceUrl,
      warning: !!p.warning,
      deadline: !!p.deadline,
      verify: !!rule.verify,
    });
  }
  return drafts.sort((a, b) => a.order - b.order || a.ruleKey.localeCompare(b.ruleKey));
}

// ── Diff ─────────────────────────────────────────────────────

export type ExistingItem = {
  id: string;
  ruleKey: string | null;
  ruleVersion: number | null;
  status: string;
  hasDocuments: boolean;
  isCustom: boolean;
  dueAt: Date | null;
  title: unknown;
  instructions: unknown;
  category: string;
  requiredDocumentType: string | null;
};

export type ChecklistDiff = {
  added: ChecklistItemDraft[];
  /** Untouched items that are simply removed. */
  removed: ExistingItem[];
  /** Items no longer needed but kept as NOT_APPLICABLE (they have documents or progress). */
  markedNotApplicable: ExistingItem[];
  changed: { existing: ExistingItem; draft: ChecklistItemDraft }[];
  unchanged: number;
};

const sameDate = (a: Date | null, b: Date | null) => (a?.getTime() ?? null) === (b?.getTime() ?? null);

/** Compare the current checklist with freshly evaluated drafts. Never deletes touched items. */
export function diffChecklist(existing: ExistingItem[], drafts: ChecklistItemDraft[]): ChecklistDiff {
  const diff: ChecklistDiff = { added: [], removed: [], markedNotApplicable: [], changed: [], unchanged: 0 };
  const byKey = new Map(existing.filter((e) => e.ruleKey && !e.isCustom).map((e) => [e.ruleKey!, e]));
  for (const d of drafts) {
    const e = byKey.get(d.ruleKey);
    if (!e) {
      diff.added.push(d);
      continue;
    }
    byKey.delete(d.ruleKey);
    if (e.status === "NOT_APPLICABLE") {
      // Was set aside earlier and is needed again.
      diff.changed.push({ existing: e, draft: d });
    } else if (
      e.ruleVersion !== d.ruleVersion ||
      !sameDate(e.dueAt, d.dueAt) ||
      JSON.stringify(e.title) !== JSON.stringify(d.title) ||
      JSON.stringify(e.instructions) !== JSON.stringify(d.instructions) ||
      e.category !== d.category ||
      (e.requiredDocumentType ?? null) !== d.requiredDocumentType
    ) {
      diff.changed.push({ existing: e, draft: d });
    } else diff.unchanged++;
  }
  for (const e of byKey.values()) {
    if (e.status === "NOT_APPLICABLE") continue;
    if (e.hasDocuments || e.status !== "TODO") diff.markedNotApplicable.push(e);
    else diff.removed.push(e);
  }
  return diff;
}

export function diffSummary(d: ChecklistDiff) {
  return {
    added: d.added.length,
    removed: d.removed.length + d.markedNotApplicable.length,
    changed: d.changed.length,
    isEmpty: d.added.length + d.removed.length + d.markedNotApplicable.length + d.changed.length === 0,
  };
}
