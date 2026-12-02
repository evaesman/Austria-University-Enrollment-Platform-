import type { AiOutcome, CaseStage, Prisma, Track } from "@prisma/client";
import { db } from "@/lib/db";
import { TRACK_STAGES } from "@/lib/stages";

/**
 * Analytics page (O6). Every figure comes from first-party data: AnalyticsEvent (funnel, return
 * reasons), AiStepLog + HumanStepLog (AI share, human minutes), CaseEvent (time per stage) and
 * Payment (revenue). Pure helpers are exported for the unit tests.
 */

export const AI_SHARE_TARGET = 0.8;
const DAY = 86_400_000;

export type ReportRange = { from: Date; to: Date; track?: Track };

/** Monday 00:00 UTC of the week that contains `d`. */
export function weekStart(d: Date): Date {
  const day = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dow = (day.getUTCDay() + 6) % 7; // Monday = 0
  return new Date(day.getTime() - dow * DAY);
}

/** Week starts from the week of `from` to the week of `to`. */
export function weeksBetween(from: Date, to: Date): Date[] {
  const out: Date[] = [];
  for (let w = weekStart(from).getTime(); w <= to.getTime(); w += 7 * DAY) out.push(new Date(w));
  return out;
}

const key = (d: Date) => d.toISOString().slice(0, 10);

/**
 * AI share per week (spec 9): AI steps accepted as is ÷ all completed case steps.
 * Completed steps = AI steps with an outcome + human steps that didn't act on an AI output
 * (those are already counted through their AI step).
 */
export function aiShareByWeek(
  aiSteps: { at: Date; outcome: AiOutcome }[],
  humanOnlySteps: { at: Date }[],
  weeks: Date[],
) {
  const rows = new Map(weeks.map((w) => [key(w), { week: w, accepted: 0, total: 0 }]));
  for (const s of aiSteps) {
    const r = rows.get(key(weekStart(s.at)));
    if (!r) continue;
    r.total++;
    if (s.outcome === "ACCEPTED_AS_IS") r.accepted++;
  }
  for (const s of humanOnlySteps) {
    const r = rows.get(key(weekStart(s.at)));
    if (r) r.total++;
  }
  return [...rows.values()].map((r) => ({ ...r, share: r.total ? r.accepted / r.total : null }));
}

/** Human minutes per active case, per week. */
export function humanMinutesByWeek(steps: { at: Date; caseId: string; seconds: number }[], weeks: Date[]) {
  const rows = new Map(weeks.map((w) => [key(w), { week: w, seconds: 0, cases: new Set<string>() }]));
  for (const s of steps) {
    const r = rows.get(key(weekStart(s.at)));
    if (!r) continue;
    r.seconds += s.seconds;
    r.cases.add(s.caseId);
  }
  return [...rows.values()].map((r) => ({ week: r.week, minutes: r.seconds / 60, cases: r.cases.size, perCase: r.cases.size ? r.seconds / 60 / r.cases.size : null }));
}

/**
 * Average days spent in each stage, for stays that ended inside the range.
 * `changes` are a case's STAGE_CHANGED events in time order; the case starts in DOCUMENTS.
 */
export function stageDurations(
  cases: { track: Track; createdAt: Date; changes: { at: Date; from: CaseStage; to: CaseStage }[] }[],
  range: { from: Date; to: Date },
) {
  const sums = new Map<CaseStage, { days: number; n: number }>();
  for (const c of cases) {
    let since = c.createdAt;
    for (const ch of c.changes) {
      if (ch.at >= range.from && ch.at <= range.to) {
        const s = sums.get(ch.from) ?? { days: 0, n: 0 };
        s.days += (ch.at.getTime() - since.getTime()) / DAY;
        s.n++;
        sums.set(ch.from, s);
      }
      since = ch.at;
    }
  }
  const order = [...new Set([...TRACK_STAGES.A, ...TRACK_STAGES.B])];
  return order.filter((s) => sums.has(s)).map((stage) => ({ stage, avgDays: sums.get(stage)!.days / sums.get(stage)!.n, n: sums.get(stage)!.n }));
}

export function topCounts(values: string[], limit = 10) {
  const m = new Map<string, number>();
  for (const v of values) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit).map(([label, count]) => ({ label, count }));
}

export const FUNNEL_STEPS = ["visitors", "quiz", "signup", "part1", "submitted", "admitted"] as const;
export type FunnelStep = (typeof FUNNEL_STEPS)[number];

// ───────────────────────────── Loader ─────────────────────────────

// TODO(mvp): funnel by cohort (people who signed up in the range) once there is real history. See TODO.md.

export async function buildReport(range: ReportRange) {
  const { from, to, track } = range;
  const inRange = { gte: from, lte: to };
  const trackCases = track ? (await db.case.findMany({ where: { track }, select: { id: true } })).map((c) => c.id) : null;
  const caseFilter = trackCases ? { caseId: { in: trackCases } } : {};
  const ev = (name: string, extra: Prisma.AnalyticsEventWhereInput = {}) =>
    db.analyticsEvent.findMany({ where: { name, createdAt: inRange, ...extra }, select: { anonId: true, userId: true, caseId: true, props: true, track: true } });

  const [pageViews, quizzes, signups, part1, stageChanges, formsApproved, returns, ai, human, payments, stageEvents, devSample] = await Promise.all([
    ev("page_view"),
    ev("quiz_completed"),
    ev("signup", track ? { track } : {}),
    ev("payment_part1_paid", track ? { track } : {}),
    ev("case_stage_changed", track ? { track } : {}),
    ev("form_approved", { ...(track ? { track } : {}) }),
    ev("document_returned", track ? { track } : {}),
    db.aiStepLog.findMany({ where: { updatedAt: inRange, outcome: { not: null }, ...caseFilter }, select: { updatedAt: true, outcome: true } }),
    db.humanStepLog.findMany({ where: { createdAt: inRange, ...caseFilter }, select: { createdAt: true, caseId: true, humanSeconds: true, aiStepLogId: true } }),
    db.payment.findMany({
      where: { paidAt: inRange, OR: [{ status: { in: ["PAID", "REFUNDED"] } }, { kind: "REFUND" }], ...(track ? { order: { case: { track } } } : {}) },
      select: { amountCents: true, kind: true, order: { select: { case: { select: { track: true } } } } },
    }),
    db.case.findMany({
      where: { ...(track ? { track } : {}), timeline: { some: { kind: "STAGE_CHANGED", createdAt: inRange } } },
      select: { track: true, createdAt: true, timeline: { where: { kind: "STAGE_CHANGED" }, orderBy: { createdAt: "asc" }, select: { createdAt: true, payload: true } } },
    }),
    Promise.all([
      db.aiStepLog.count({ where: { meta: { path: ["devSample"], equals: true } } }),
      db.analyticsEvent.count({ where: { props: { path: ["devSample"], equals: true } } }),
    ]),
  ]);

  const distinct = (rows: { anonId: string | null; userId: string | null; caseId?: string | null }[], by: "visitor" | "case") =>
    new Set(rows.map((r) => (by === "case" ? r.caseId : r.anonId ?? r.userId)).filter(Boolean)).size;
  const reached = (stages: CaseStage[]) =>
    distinct(stageChanges.filter((e) => stages.includes((e.props as { to?: CaseStage })?.to as CaseStage)), "case");
  const erasmusSubmitted = formsApproved.filter((e) => (e.props as { kind?: string })?.kind === "ERASMUS_HOME_APPLICATION");
  const submittedCases = new Set([
    ...stageChanges.filter((e) => ["APPLIED"].includes((e.props as { to?: string })?.to ?? "")).map((e) => e.caseId),
    ...erasmusSubmitted.map((e) => e.caseId),
  ]);
  submittedCases.delete(null);

  const funnel: { step: FunnelStep; count: number; allTracks?: boolean }[] = [
    // Page views need analytics consent (D-055); anyone who took the quiz visited too, so count both.
    { step: "visitors", count: distinct([...pageViews, ...quizzes], "visitor"), allTracks: !!track },
    { step: "quiz", count: distinct(quizzes, "visitor"), allTracks: !!track },
    { step: "signup", count: signups.length },
    { step: "part1", count: distinct(part1, "case") },
    { step: "submitted", count: submittedCases.size },
    { step: "admitted", count: reached(["ADMITTED", "NOMINATED"]) },
  ];

  const weeks = weeksBetween(from, to);
  const aiShare = aiShareByWeek(
    ai.map((a) => ({ at: a.updatedAt, outcome: a.outcome! })),
    human.filter((h) => !h.aiStepLogId).map((h) => ({ at: h.createdAt })),
    weeks,
  );
  const totals = aiShare.reduce((t, w) => ({ accepted: t.accepted + w.accepted, total: t.total + w.total }), { accepted: 0, total: 0 });
  const humanMinutes = humanMinutesByWeek(human.map((h) => ({ at: h.createdAt, caseId: h.caseId, seconds: h.humanSeconds })), weeks);
  const returnReasons = topCounts(returns.flatMap((e) => ((e.props as { reasons?: string[] })?.reasons ?? ["other"])));
  const timePerStage = stageDurations(
    stageEvents.map((c) => ({
      track: c.track,
      createdAt: c.createdAt,
      changes: c.timeline.map((e) => ({ at: e.createdAt, ...(e.payload as { from: CaseStage; to: CaseStage }) })),
    })),
    range,
  );
  const revenue = (["A", "B"] as const)
    .filter((t) => !track || t === track)
    .map((t) => {
      const rows = payments.filter((p) => p.order.case.track === t);
      const gross = rows.filter((p) => p.kind !== "REFUND").reduce((n, p) => n + p.amountCents, 0);
      const refunds = rows.filter((p) => p.kind === "REFUND").reduce((n, p) => n + p.amountCents, 0);
      return { track: t, grossCents: gross, refundCents: -refunds, netCents: gross + refunds, payments: rows.filter((p) => p.kind !== "REFUND").length };
    });

  return {
    range,
    funnel,
    aiShare,
    aiShareTotal: totals.total ? totals.accepted / totals.total : null,
    aiShareCounts: totals,
    humanMinutes,
    returnReasons,
    timePerStage,
    revenue,
    devSample: devSample[0] + devSample[1] > 0,
  };
}

export type Report = Awaited<ReturnType<typeof buildReport>>;

/** Default range: the last 12 full weeks plus this one. */
export function defaultRange(now = new Date()) {
  const to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999));
  return { from: new Date(weekStart(now).getTime() - 12 * 7 * DAY), to };
}

/** Parse ?from=YYYY-MM-DD&to=YYYY-MM-DD&track=A|B, falling back to the default range. */
export function parseRange(sp: { from?: string; to?: string; track?: string }, now = new Date()): ReportRange {
  const def = defaultRange(now);
  const day = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00Z`) : null);
  let from = day(sp.from) ?? def.from;
  const toDay = day(sp.to);
  let to = toDay ? new Date(toDay.getTime() + DAY - 1) : def.to;
  if (from > to) [from, to] = [new Date(to.getTime() - DAY + 1), new Date(from.getTime() + DAY - 1)];
  if (to.getTime() - from.getTime() > 400 * DAY) from = new Date(to.getTime() - 400 * DAY);
  const track = sp.track === "A" || sp.track === "B" ? sp.track : undefined;
  return { from, to, track };
}

/** CSV export of the whole report: one row per figure. */
export function reportCsv(r: Report): string {
  const rows: (string | number)[][] = [["section", "key", "value", "detail"]];
  const d = (x: Date) => x.toISOString().slice(0, 10);
  rows.push(["range", "from", d(r.range.from), ""], ["range", "to", d(r.range.to), ""], ["range", "track", r.range.track ?? "all", ""]);
  for (const f of r.funnel) rows.push(["funnel", f.step, f.count, f.allTracks ? "all tracks" : ""]);
  for (const w of r.aiShare) rows.push(["ai_share", d(w.week), w.share === null ? "" : w.share.toFixed(4), `${w.accepted}/${w.total}`]);
  for (const w of r.humanMinutes) rows.push(["human_minutes_per_case", d(w.week), w.perCase === null ? "" : w.perCase.toFixed(1), `${w.minutes.toFixed(1)} min / ${w.cases} cases`]);
  for (const x of r.returnReasons) rows.push(["return_reason", x.label, x.count, ""]);
  for (const s of r.timePerStage) rows.push(["days_in_stage", s.stage, s.avgDays.toFixed(1), `n=${s.n}`]);
  for (const v of r.revenue) rows.push(["revenue_net_eur", v.track, (v.netCents / 100).toFixed(2), `gross ${(v.grossCents / 100).toFixed(2)}, refunds ${(v.refundCents / 100).toFixed(2)}`]);
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

function csvCell(v: string | number) {
  const s = String(v);
  // Neutralise spreadsheet formulas and quote when needed.
  const safe = /^[=+\-@\t\r]/.test(s) && typeof v === "string" ? `'${s}` : s;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}
