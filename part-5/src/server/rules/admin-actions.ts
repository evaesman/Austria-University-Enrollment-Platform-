"use server";
import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { assertCan } from "@/lib/permissions";
import { audit } from "@/lib/audit";
import { ruleInputSchema, type RuleFormInput } from "@/lib/schemas/rule";
import { applyRulesToCase, evaluateCaseWithRules, publishedRules, toRuleInput } from "./service";
import type { RuleInput } from "./types";
import { notify } from "@/server/notifications/notify";
import { tr } from "@/lib/utils";

type Fail = { ok: false; error: string };

function asRuleInput(input: RuleFormInput, version: number): RuleInput {
  return { ...input, version, sourceName: input.sourceName, verify: input.verify };
}

/** Published rules with this draft swapped in for its key. */
async function rulesWithDraft(draft: RuleInput) {
  const published = await publishedRules(draft.track);
  return [...published.filter((r) => r.key !== draft.key), draft];
}

export async function saveRuleDraft(raw: unknown): Promise<{ ok: true; id: string } | Fail> {
  const user = await requireUser();
  assertCan(user, "rules:write");
  const parsed = ruleInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  const input = parsed.data;
  const data = {
    key: input.key,
    track: input.track,
    title: input.title,
    description: input.description,
    conditions: input.conditions as Prisma.InputJsonValue,
    produces: input.produces as Prisma.InputJsonValue,
    sourceUrl: input.sourceUrl,
    sourceName: input.sourceName,
    ownerId: input.ownerId ?? user.id,
    reviewIntervalDays: input.reviewIntervalDays,
    verify: input.verify,
  };

  const existing = input.id ? await db.rule.findUnique({ where: { id: input.id } }) : null;
  let id: string;
  if (existing && existing.status === "DRAFT") {
    id = (await db.rule.update({ where: { id: existing.id }, data })).id;
  } else {
    // New rule, or a change to a published/archived one → new DRAFT version (one open draft per key).
    const openDraft = await db.rule.findFirst({ where: { key: input.key, status: "DRAFT" } });
    if (openDraft) {
      id = (await db.rule.update({ where: { id: openDraft.id }, data })).id;
    } else {
      const max = await db.rule.aggregate({ where: { key: input.key }, _max: { version: true } });
      if (!existing && max._max.version) return { ok: false, error: "keyExists" };
      id = (await db.rule.create({ data: { ...data, version: (max._max.version ?? 0) + 1, status: "DRAFT", lastCheckedAt: existing?.lastCheckedAt ?? new Date() } })).id;
    }
  }
  await audit(user, "rule.saveDraft", "Rule", id, { key: input.key });
  revalidatePath("/[locale]/office/rules", "layout");
  return { ok: true, id };
}

export async function markRuleChecked(id: string) {
  const user = await requireUser();
  assertCan(user, "rules:write");
  await db.rule.update({ where: { id }, data: { lastCheckedAt: new Date() } });
  await audit(user, "rule.markChecked", "Rule", id);
  revalidatePath("/[locale]/office/rules", "layout");
  return { ok: true as const };
}

export async function archiveRule(id: string) {
  const user = await requireUser();
  assertCan(user, "rules:publish");
  await db.rule.update({ where: { id }, data: { status: "ARCHIVED" } });
  await audit(user, "rule.archive", "Rule", id);
  revalidatePath("/[locale]/office/rules", "layout");
  return { ok: true as const };
}

/** Which open cases would see a checklist change if this rule version were published? */
async function computeImpact(rule: RuleInput) {
  const rules = await rulesWithDraft(rule);
  const cases = await db.case.findMany({
    where: { track: rule.track, deletedAt: null, stage: { not: "CLOSED" } },
    select: { id: true, student: { select: { name: true } } },
  });
  const affected: { caseId: string; student: string; added: number; removed: number; changed: number }[] = [];
  for (const c of cases) {
    const { summary } = await applyRulesToCase(c.id, { dryRun: true, rulesOverride: rules });
    if (!summary.isEmpty) affected.push({ caseId: c.id, student: c.student.name, ...summary });
  }
  return { total: cases.length, affected };
}

export async function ruleImpact(id: string) {
  const user = await requireUser();
  assertCan(user, "rules:read");
  const rule = await db.rule.findUniqueOrThrow({ where: { id } });
  return computeImpact(toRuleInput(rule));
}

export async function previewRule(raw: unknown, caseId: string, locale: string) {
  const user = await requireUser();
  assertCan(user, "rules:read");
  const parsed = ruleInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false as const, error: "invalid" };
  const draft = asRuleInput(parsed.data, 0);
  const drafts = await evaluateCaseWithRules(caseId, await rulesWithDraft(draft));
  return {
    ok: true as const,
    items: drafts.map((d) => ({
      key: d.ruleKey,
      title: tr(d.title, locale),
      category: d.category,
      dueAt: d.dueAt?.toISOString() ?? null,
      isThisRule: d.ruleKey === draft.key,
    })),
    matches: drafts.some((d) => d.ruleKey === draft.key),
  };
}

/** Publish a draft: archive the previous published version; optionally push the change to affected cases. */
export async function publishRule(id: string, opts: { pushUpdates: boolean }) {
  const user = await requireUser();
  assertCan(user, "rules:publish");
  const rule = await db.rule.findUniqueOrThrow({ where: { id } });
  if (rule.status !== "DRAFT") return { ok: false as const, error: "notDraft" };
  const impact = opts.pushUpdates ? await computeImpact(toRuleInput(rule)) : { affected: [], total: 0 };

  await db.$transaction([
    db.rule.updateMany({ where: { key: rule.key, status: "PUBLISHED" }, data: { status: "ARCHIVED" } }),
    db.rule.update({ where: { id }, data: { status: "PUBLISHED", lastCheckedAt: new Date() } }),
  ]);
  await audit(user, "rule.publish", "Rule", id, { key: rule.key, version: rule.version, pushed: impact.affected.length });

  for (const a of impact.affected) {
    await applyRulesToCase(a.caseId, { actorId: user.id, reason: `rule:${rule.key}@v${rule.version}` });
    const c = await db.case.findUnique({ where: { id: a.caseId }, select: { studentId: true } });
    if (c) await notify(c.studentId, "RULE_CHANGED", { key: "ruleChanged" }, "/app/checklist");
  }
  revalidatePath("/[locale]/office/rules", "layout");
  return { ok: true as const, pushed: impact.affected.length };
}
