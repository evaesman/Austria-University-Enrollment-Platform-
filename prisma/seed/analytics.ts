import type { AiOutcome, AiStep, Prisma } from "@prisma/client";
import type { SeedCtx } from "./seed";

/**
 * [DEV SAMPLE] 12 weeks of generated history so the analytics page (O6) has something to show in
 * development. Every row is marked: AiStepLog.meta.devSample = true, AnalyticsEvent.props.devSample = true,
 * and visitor/case ids start with "dev-". The analytics page shows a notice while such rows exist.
 * Never run this against production data.
 */
export async function seedAnalytics({ db, students, prog }: SeedCtx) {
  const DAY = 86_400_000;
  const now = Date.now();
  let state = 42;
  const rand = () => ((state = (state * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)]!;
  const at = (week: number) => new Date(now - (week * 7 + rand() * 6.5) * DAY);

  const events: Prisma.AnalyticsEventCreateManyInput[] = [];
  const ev = (name: string, createdAt: Date, data: Partial<Prisma.AnalyticsEventCreateManyInput> = {}) =>
    events.push({ name, createdAt, updatedAt: createdAt, ...data, props: { devSample: true, ...((data.props as object) ?? {}) } });
  const ai: Prisma.AiStepLogCreateManyInput[] = [];
  const human: Prisma.HumanStepLogCreateManyInput[] = [];
  const steps: AiStep[] = ["DOC_CHECK", "DOC_CHECK", "CHAT_REPLY", "CHAT_REPLY", "CHAT_REPLY", "PREFILL", "CHECKLIST"];
  const reasons = ["blurry", "apostille", "apostille", "translation", "nameMismatch", "missingPages", "wrongDocument", "other"] as const;
  const caseIds = students.map((s) => s.caseId);

  for (let w = 12; w >= 1; w--) {
    const growth = 13 - w; // 1 … 12, older weeks first
    // Funnel: visitors → quiz → signup → Part 1 → submitted → admitted/nominated.
    const visitors = 90 + growth * 12;
    for (let i = 0; i < visitors; i++) {
      const anon = `dev-anon-${w}-${i}`;
      const t = at(w);
      ev("page_view", t, { anonId: anon, path: "/" });
      if (rand() < 0.3) ev("quiz_completed", t, { anonId: anon });
    }
    const signups = 5 + Math.floor(growth / 2);
    for (let i = 0; i < signups; i++) {
      const track = rand() < 0.75 ? "A" : "B";
      const caseId = `dev-case-${w}-${i}`;
      ev("signup", at(w), { anonId: `dev-anon-${w}-${i}`, track });
      if (rand() < 0.55) {
        ev("payment_part1_paid", at(w), { caseId, track });
        if (rand() < 0.6) {
          if (track === "A") ev("case_stage_changed", at(w), { caseId, track, props: { from: "DOCUMENTS", to: "APPLIED" } });
          else ev("form_approved", at(w), { caseId, track, props: { kind: "ERASMUS_HOME_APPLICATION" } });
          if (rand() < 0.5) ev("case_stage_changed", at(w), { caseId, track, props: { from: track === "A" ? "APPLIED" : "DOCUMENTS", to: track === "A" ? "ADMITTED" : "NOMINATED" } });
        }
      }
    }
    for (let i = 0; i < 3 + Math.floor(rand() * 4); i++) {
      ev("document_returned", at(w), { caseId: `dev-case-${w}-r${i}`, track: "A", props: { type: "DIPLOMA", reasons: [pick(reasons)] } });
    }

    // AI share rising from about 35% to about 70%, as agents hand more steps to the AI.
    const acceptRate = 0.35 + (growth / 12) * 0.35;
    for (let i = 0; i < 30 + growth * 2; i++) {
      const t = at(w);
      const r = rand();
      const outcome: AiOutcome = r < acceptRate ? "ACCEPTED_AS_IS" : r < acceptRate + 0.18 ? "EDITED_BY_HUMAN" : r < acceptRate + 0.26 ? "REJECTED" : "ESCALATED";
      ai.push({
        caseId: pick(caseIds),
        step: pick(steps),
        provider: "mock",
        model: "dev-sample",
        inputTokens: 800 + Math.floor(rand() * 1500),
        outputTokens: 120 + Math.floor(rand() * 400),
        latencyMs: 900 + Math.floor(rand() * 2500),
        outcome,
        humanSeconds: outcome === "ACCEPTED_AS_IS" ? 20 + Math.floor(rand() * 40) : 90 + Math.floor(rand() * 300),
        meta: { devSample: true },
        createdAt: t,
        updatedAt: t,
      });
    }
    // Steps people did without an AI output (calls, custom checklist items…), fewer over time.
    for (let i = 0; i < Math.max(4, 16 - growth); i++) {
      const t = at(w);
      human.push({ caseId: pick(caseIds), actorId: "dev-sample", action: "dev.sample", humanSeconds: 300 + Math.floor(rand() * 900), createdAt: t, updatedAt: t });
    }
  }
  await db.analyticsEvent.createMany({ data: events });
  await db.aiStepLog.createMany({ data: ai });
  await db.humanStepLog.createMany({ data: human });

  // Time per stage: Olga's case moved to APPLIED 12 days ago after 28 days of documents.
  const olga = students.find((s) => s.email.startsWith("olga."));
  if (olga) {
    await db.case.update({ where: { id: olga.caseId }, data: { createdAt: new Date(now - 40 * DAY), stageChangedAt: new Date(now - 12 * DAY) } });
    await db.caseEvent.updateMany({ where: { caseId: olga.caseId, kind: "STAGE_CHANGED" }, data: { createdAt: new Date(now - 12 * DAY) } });
  }

  // A shortlist for Ivan (catalogue programs, so the dashboard card has content).
  const ivan = students.find((s) => s.email.startsWith("ivan."));
  if (ivan) {
    for (const key of ["univie-ba-cs", "tuwien-ba-cs", "jku-ba-ai"]) {
      if (prog[key]) await db.shortlist.create({ data: { userId: ivan.userId, programId: prog[key] } });
    }
  }
  return { events: events.length, aiSteps: ai.length, humanSteps: human.length };
}
