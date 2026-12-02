import type { FormDraft, FormKind, Prisma } from "@prisma/client";
import { createTranslator } from "next-intl";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { assertCan, type Actor } from "@/lib/permissions";
import { semesterStart } from "@/lib/semester";
import { tr } from "@/lib/utils";
import { getConfigNumber } from "@/server/config/values";
import { trackEvent } from "@/server/analytics/track";
import { notify } from "@/server/notifications/notify";
import { moveStage } from "@/server/cases/stage";
import { caseHandlers, conversationForCase } from "@/server/chat/service";
import { getAIProvider, AIUnavailableError, type PrefillInput, type PrefillOutput, type DocCheckOutput } from "@/providers/ai";
import { FORM_DEFS, formDef, missingRequired, type FormData, type FormDef } from "./definitions";
import { requiredFunds } from "./funds";
import en from "../../../messages/en.json";
import ru from "../../../messages/ru.json";
import uk from "../../../messages/uk.json";
import de from "../../../messages/de.json";

const MESSAGES = { en, ru, uk, de } as const;

/** A form's name in a given language (for notifications). */
export function formLabel(locale: string, kind: FormKind) {
  const messages = MESSAGES[(locale as keyof typeof MESSAGES) in MESSAGES ? (locale as keyof typeof MESSAGES) : "en"];
  const t = createTranslator({ locale, messages: messages as never, namespace: "forms.kinds" as never }) as unknown as (k: string) => string;
  try {
    return t(kind);
  } catch {
    return kind;
  }
}

async function localeOf(userId: string) {
  return (await db.user.findUnique({ where: { id: userId }, select: { locale: true } }))?.locale ?? "en";
}

const caseInclude = {
  student: { select: { id: true, email: true, locale: true, profile: { include: { homeUniversity: { select: { name: true } } } } } },
  targetProgram: { include: { university: { select: { name: true } } } },
  targetErasmusPartner: { select: { hostUniversityName: true } },
} satisfies Prisma.CaseInclude;

/** Form kinds this case needs: those whose checklist rule is on the case's checklist. */
export async function relevantFormDefs(caseId: string): Promise<FormDef[]> {
  const c = await db.case.findUniqueOrThrow({ where: { id: caseId }, select: { track: true } });
  const items = await db.checklistItem.findMany({ where: { caseId, deletedAt: null, status: { not: "NOT_APPLICABLE" } }, select: { ruleKey: true } });
  const keys = new Set(items.map((i) => i.ruleKey).filter(Boolean) as string[]);
  return FORM_DEFS.filter((d) => d.track === c.track && d.ruleKeys.some((k) => keys.has(k)));
}

async function prefillInput(caseId: string, def: FormDef): Promise<PrefillInput> {
  const c = await db.case.findUniqueOrThrow({ where: { id: caseId }, include: caseInclude });
  const p = c.student.profile;
  const docs = await db.document.findMany({
    // Returned documents are known to be wrong; anything else may pre-fill (the student checks every field).
    where: { caseId, deletedAt: null, currentVersionId: { not: null }, status: { not: "RETURNED" } },
    include: { currentVersion: { include: { checks: { where: { source: "AI" }, orderBy: { createdAt: "desc" }, take: 1 } } } },
  });
  return {
    kind: def.kind,
    fields: def.fields.filter((f) => !f.computed).map((f) => f.key),
    profile: {
      passportName: p?.passportName ?? null,
      dateOfBirth: p?.dateOfBirth ? p.dateOfBirth.toISOString().slice(0, 10) : null,
      citizenship: p?.citizenship ?? null,
      email: c.student.email,
      educationLevel: p?.educationLevel ?? null,
      germanLevel: p?.germanLevel ?? null,
      englishLevel: p?.englishLevel ?? null,
      homeUniversity: p?.homeUniversity?.name ?? null,
      programAtHome: p?.programAtHome ?? null,
      ectsCompleted: p?.ectsCompleted ?? null,
    },
    caseInfo: {
      university: c.targetProgram?.university.name ?? (c.track === "B" ? (p?.homeUniversity?.name ?? null) : null),
      program: c.targetProgram ? tr(c.targetProgram.name, "en") : null,
      semester: c.targetSemester,
      hostUniversity: c.targetErasmusPartner?.hostUniversityName ?? null,
    },
    documents: docs.map((d) => {
      const x = (d.currentVersion?.checks[0]?.extracted ?? {}) as Partial<DocCheckOutput>;
      return { type: d.type, fullNameLatin: x.fullNameLatin ?? null, dateOfBirth: x.dateOfBirth ?? null, issueDate: x.issueDate ?? null, expiryDate: x.expiryDate ?? null };
    }),
  };
}

/** Recompute read-only fields (the funds calculator). */
export async function withComputed(caseId: string, def: FormDef, data: FormData): Promise<FormData> {
  if (def.kind !== "RESIDENCE_PERMIT") return data;
  const c = await db.case.findUniqueOrThrow({ where: { id: caseId }, select: { targetSemester: true, student: { select: { profile: { select: { dateOfBirth: true } } } } } });
  const dob = c.student.profile?.dateOfBirth;
  const rent = Number(String(data.fields.monthlyRent?.value ?? "").replace(",", "."));
  if (!dob) return data;
  const cfg = {
    monthlyUnder24: await getConfigNumber("funds.monthly.under24", 722.58),
    monthly24plus: await getConfigNumber("funds.monthly.age24plus", 1308.39),
    rentThreshold: await getConfigNumber("funds.rentThreshold", 386.43),
  };
  const r = requiredFunds(cfg, dob, semesterStart(c.targetSemester), Number.isFinite(rent) ? rent : 0);
  return { fields: { ...data.fields, requiredFunds: { value: r.total.toFixed(2), source: "calculator", prefilled: false, edited: false } } };
}

/** Create missing drafts for the case, pre-filled by the AI provider (logged as PREFILL steps). */
export async function ensureForms(caseId: string): Promise<FormDraft[]> {
  const defs = await relevantFormDefs(caseId);
  const existing = await db.formDraft.findMany({ where: { caseId } });
  for (const def of defs) {
    if (existing.some((f) => f.kind === def.kind)) continue;
    const provider = getAIProvider();
    let filled: PrefillOutput = {};
    let logData: Prisma.AiStepLogUncheckedCreateInput = { caseId, step: "PREFILL", provider: provider.name, model: provider.model, meta: { kind: def.kind } };
    try {
      const res = await provider.prefill(await prefillInput(caseId, def));
      filled = res.data;
      logData = { ...logData, model: res.model, inputTokens: res.usage.inputTokens, outputTokens: res.usage.outputTokens, latencyMs: res.latencyMs, meta: { kind: def.kind, fields: Object.keys(filled).length } };
    } catch (e) {
      // Pre-fill is a convenience: on failure the student gets an empty form and staff see the escalation.
      logData = { ...logData, outcome: "ESCALATED", meta: { kind: def.kind, error: e instanceof AIUnavailableError ? e.reason : "error" } };
    }
    const data: FormData = { fields: Object.fromEntries(Object.entries(filled).map(([k, v]) => [k, { value: v.value, source: v.source, prefilled: true, edited: false }])) };
    const computed = await withComputed(caseId, def, data);
    const log = await db.aiStepLog.create({ data: logData });
    await db.formDraft
      .create({ data: { caseId, kind: def.kind, data: computed as unknown as Prisma.InputJsonValue, aiData: { ...data, aiStepLogId: log.id } as unknown as Prisma.InputJsonValue } })
      .catch(() => null); // created concurrently by another request
  }
  return db.formDraft.findMany({ where: { caseId, kind: { in: defs.map((d) => d.kind) } }, orderBy: { createdAt: "asc" } });
}

async function loadForm(formId: string) {
  const f = await db.formDraft.findUnique({ where: { id: formId }, include: { case: { select: { id: true, studentId: true, assignedAgentId: true, track: true, deletedAt: true } } } });
  if (!f || f.case.deletedAt) throw new Error("Not found");
  return f;
}

/** Student saves field values. Values that differ from the pre-fill are marked as edited. */
export async function saveForm(user: Actor, formId: string, values: Record<string, string>) {
  const f = await loadForm(formId);
  assertCan(user, "form:edit", f.case);
  if (f.status !== "DRAFT" && f.status !== "RETURNED") throw new Error("Locked");
  const def = formDef(f.kind);
  const current = f.data as unknown as FormData;
  const ai = (f.aiData ?? { fields: {} }) as unknown as FormData;
  const fields = { ...current.fields };
  for (const fd of def.fields) {
    if (fd.computed || !(fd.key in values)) continue;
    const value = String(values[fd.key] ?? "").slice(0, 2000);
    const pre = ai.fields[fd.key];
    fields[fd.key] = {
      value,
      source: pre && pre.value === value ? pre.source : value ? "student" : null,
      prefilled: !!pre && pre.value === value,
      edited: !!pre && pre.value !== value,
    };
  }
  const data = await withComputed(f.caseId, def, { fields });
  return db.formDraft.update({ where: { id: f.id }, data: { data: data as unknown as Prisma.InputJsonValue } });
}

export async function submitFormForReview(user: Actor, formId: string) {
  const f = await loadForm(formId);
  assertCan(user, "form:edit", f.case);
  if (f.status !== "DRAFT" && f.status !== "RETURNED") throw new Error("Locked");
  const missing = missingRequired(formDef(f.kind), f.data as unknown as FormData);
  if (missing.length) return { ok: false as const, missing };
  await db.formDraft.update({ where: { id: f.id }, data: { status: "READY_FOR_REVIEW", returnNote: null } });
  await db.checklistItem.updateMany({ where: { caseId: f.caseId, ruleKey: { in: formDef(f.kind).ruleKeys }, status: { in: ["TODO", "BLOCKED", "IN_PROGRESS"] } }, data: { status: "IN_REVIEW" } });
  const conv = await conversationForCase(f.caseId);
  for (const id of await caseHandlers(conv)) {
    await notify(id, "FORM_READY", { key: "formReadyForReview", params: { form: formLabel(await localeOf(id), f.kind) } }, `/office/cases/${f.caseId}?tab=forms&form=${f.id}`);
  }
  return { ok: true as const };
}

export async function reviewForm(user: Actor, formId: string, decision: "APPROVE" | "RETURN", note: string | null, humanSeconds = 0) {
  const f = await loadForm(formId);
  assertCan(user, "form:review", f.case);
  if (f.status !== "READY_FOR_REVIEW") throw new Error("Not ready");
  const approve = decision === "APPROVE";
  await db.formDraft.update({
    where: { id: f.id },
    data: approve ? { status: "APPROVED", approvedById: user.id, approvedAt: new Date(), returnNote: null } : { status: "RETURNED", returnNote: note },
  });
  if (!approve) {
    await db.checklistItem.updateMany({ where: { caseId: f.caseId, ruleKey: { in: formDef(f.kind).ruleKeys }, status: "IN_REVIEW" }, data: { status: "BLOCKED", note } });
  }
  // AI share: approved without any student edit = the pre-fill was accepted as is.
  const data = f.data as unknown as FormData;
  const edited = Object.values(data.fields).some((v) => v.edited);
  const ai = f.aiData as { aiStepLogId?: string } | null;
  if (ai?.aiStepLogId) {
    await db.aiStepLog.update({ where: { id: ai.aiStepLogId }, data: { outcome: approve ? (edited ? "EDITED_BY_HUMAN" : "ACCEPTED_AS_IS") : "REJECTED", humanSeconds } }).catch(() => null);
  }
  await db.humanStepLog.create({ data: { caseId: f.caseId, actorId: user.id, action: approve ? "form.approve" : "form.return", humanSeconds, aiStepLogId: ai?.aiStepLogId ?? null } });
  await audit(user, approve ? "form.approve" : "form.return", "FormDraft", f.id, { note });
  if (approve) await trackEvent("form_approved", { userId: user.id, caseId: f.caseId, track: f.case.track, props: { kind: f.kind } });
  const student = await db.user.findUnique({ where: { id: f.case.studentId }, select: { locale: true } });
  await notify(
    f.case.studentId,
    approve ? "FORM_APPROVED" : "FORM_RETURNED",
    { key: approve ? "formApproved" : "formReturned", params: { form: formLabel(student?.locale ?? "en", f.kind) } },
    `/app/applications/${f.kind.toLowerCase()}`,
  );
}

/** "I've submitted it": the student submitted the real form themselves; the case moves on. */
export async function markFormSubmitted(user: Actor, formId: string) {
  const f = await loadForm(formId);
  assertCan(user, "form:edit", f.case);
  if (f.status !== "APPROVED") throw new Error("Not approved");
  const def = formDef(f.kind);
  await db.formDraft.update({ where: { id: f.id }, data: { status: "SUBMITTED_BY_STUDENT", submittedAt: new Date() } });
  await db.checklistItem.updateMany({ where: { caseId: f.caseId, deletedAt: null, ruleKey: { in: def.ruleKeys }, status: { not: "NOT_APPLICABLE" } }, data: { status: "DONE" } });
  if (def.stageOnSubmit) await moveStage(f.caseId, def.stageOnSubmit, user, { forwardOnly: true, reason: `form:${f.kind}` });
  const conv = await conversationForCase(f.caseId);
  for (const id of await caseHandlers(conv)) {
    await notify(id, "FORM_SUBMITTED", { key: "formSubmittedByStudent", params: { form: formLabel(await localeOf(id), f.kind) } }, `/office/cases/${f.caseId}?tab=forms`, { email: false });
  }
}
