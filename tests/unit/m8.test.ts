import { describe, expect, it } from "vitest";
import { blockingItems, nextDeadline, riskBand, riskScore } from "@/server/cases/risk";
import { parseQueueFilter, sortQueue } from "@/server/cases/office-cases";
import { nextAction, pickNextStep } from "@/server/cases/dashboard";
import { aiShareByWeek, humanMinutesByWeek, parseRange, reportCsv, stageDurations, topCounts, weekStart, weeksBetween, type Report } from "@/server/analytics/report";
import { coerceConfigValue, slotStarts } from "@/server/admin/service";

const d = (s: string) => new Date(`${s}T12:00:00Z`);

describe("risk score", () => {
  const now = d("2026-12-01");
  it("is days to the nearest deadline minus open blocking items", () => {
    const score = riskScore(
      {
        deadlines: [{ dueAt: d("2027-01-08") }, { dueAt: d("2026-12-21") }],
        items: [
          { status: "TODO", dueAt: d("2026-12-15") }, // before the deadline: blocking
          { status: "BLOCKED", dueAt: null }, // blocked: always blocking
          { status: "TODO", dueAt: d("2027-02-01") }, // after: not blocking
          { status: "DONE", dueAt: d("2026-12-10") }, // done: not blocking
        ],
      },
      now,
    );
    expect(score).toBe(20 - 2);
  });
  it("is null without an upcoming deadline, and past deadlines don't count", () => {
    expect(riskScore({ deadlines: [{ dueAt: d("2026-11-01") }], items: [] }, now)).toBeNull();
    expect(nextDeadline([{ dueAt: d("2026-11-30") }, { dueAt: d("2026-12-01") }], now)?.dueAt).toEqual(d("2026-12-01"));
  });
  it("bands", () => {
    expect([riskBand(null), riskBand(-3), riskBand(13), riskBand(14), riskBand(30)]).toEqual(["grey", "red", "red", "amber", "green"]);
    expect(blockingItems([{ status: "IN_REVIEW", dueAt: d("2026-12-02") }], d("2026-12-10"))).toBe(0);
  });
});

describe("case queue", () => {
  const row = (name: string, risk: number | null, opts: { exc?: boolean; due?: string; updated?: string } = {}) => ({
    student: { name, email: `${name}@x` },
    risk,
    isException: !!opts.exc,
    nextDeadline: opts.due ? { dueAt: d(opts.due) } : null,
    updatedAt: d(opts.updated ?? "2026-11-01"),
  });
  const list = [row("b", 30, { due: "2027-01-01" }), row("a", null), row("c", 5, { due: "2027-02-01", updated: "2026-11-20" }), row("z", 50, { exc: true })];
  it("puts exceptions first, then sorts; missing scores go last", () => {
    expect(sortQueue(list, "risk").map((r) => r.student.name)).toEqual(["z", "c", "b", "a"]);
    expect(sortQueue(list, "deadline").map((r) => r.student.name)).toEqual(["z", "b", "c", "a"]);
    expect(sortQueue(list, "student").map((r) => r.student.name)).toEqual(["z", "a", "b", "c"]);
    expect(sortQueue(list, "updated")[1]!.student.name).toBe("c");
  });
  it("keeps only valid filter values", () => {
    expect(parseQueueFilter({ track: "C", stage: "APPLIED", mode: "AI_ASSISTED", review: "1", exceptions: "yes", sort: "risk", junk: "x", q: "" })).toEqual({
      stage: "APPLIED",
      mode: "AI_ASSISTED",
      review: "1",
      sort: "risk",
    });
  });
});

describe("dashboard next step", () => {
  const item = (id: string, status: string, due: string | null, extra: Record<string, unknown> = {}) => ({
    id,
    status,
    dueAt: due ? d(due) : null,
    order: 0,
    category: "OTHER",
    requiredDocumentType: null,
    ruleKey: null,
    createdAt: d("2026-11-01"),
    ...extra,
  }) as Parameters<typeof pickNextStep>[0][number];
  it("prefers blocked, then the earliest date; skips items waiting for review", () => {
    const items = [item("late", "TODO", "2027-03-01"), item("soon", "TODO", "2026-12-20"), item("review", "IN_REVIEW", "2026-12-02"), item("nodate", "TODO", null)];
    expect(pickNextStep(items)?.id).toBe("soon");
    expect(pickNextStep([...items, item("blocked", "BLOCKED", "2027-05-01")])?.id).toBe("blocked");
    expect(pickNextStep([item("done", "DONE", null)])).toBeNull();
  });
  it("chooses the right action", () => {
    expect(nextAction(item("a", "TODO", null, { category: "DOCUMENT", requiredDocumentType: "PASSPORT" })).href).toBe("/app/documents?type=PASSPORT&item=a");
    expect(nextAction(item("b", "TODO", null, { category: "FORM", ruleKey: "A.ru.permit" }))).toEqual({ kind: "form", href: "/app/applications/residence_permit" });
    expect(nextAction(item("c", "TODO", null, { category: "PAYMENT" })).kind).toBe("pay");
    expect(nextAction(item("d", "TODO", null, { category: "APPOINTMENT" })).kind).toBe("book");
  });
});

describe("analytics", () => {
  it("weeks start on Monday (UTC)", () => {
    expect(weekStart(d("2026-12-03")).toISOString().slice(0, 10)).toBe("2026-11-30");
    expect(weekStart(d("2026-11-29")).toISOString().slice(0, 10)).toBe("2026-11-23");
    expect(weeksBetween(d("2026-11-10"), d("2026-12-01")).length).toBe(4);
  });
  it("AI share = accepted as is ÷ (AI steps with an outcome + human-only steps)", () => {
    const weeks = weeksBetween(d("2026-11-23"), d("2026-12-06"));
    const res = aiShareByWeek(
      [
        { at: d("2026-11-24"), outcome: "ACCEPTED_AS_IS" },
        { at: d("2026-11-25"), outcome: "EDITED_BY_HUMAN" },
        { at: d("2026-11-26"), outcome: "ACCEPTED_AS_IS" },
        { at: d("2026-12-01"), outcome: "ESCALATED" },
      ],
      [{ at: d("2026-11-27") }],
      weeks,
    );
    expect(res.map((r) => [r.accepted, r.total, r.share])).toEqual([
      [2, 4, 0.5],
      [0, 1, 0],
    ]);
    expect(aiShareByWeek([], [], weeks)[0]!.share).toBeNull();
  });
  it("human minutes per case", () => {
    const res = humanMinutesByWeek([{ at: d("2026-12-01"), caseId: "a", seconds: 600 }, { at: d("2026-12-02"), caseId: "b", seconds: 1200 }, { at: d("2026-12-02"), caseId: "a", seconds: 600 }], [weekStart(d("2026-12-01"))]);
    expect(res[0]).toMatchObject({ minutes: 40, cases: 2, perCase: 20 });
  });
  it("time per stage counts stays that ended inside the range", () => {
    const res = stageDurations(
      [
        { track: "A", createdAt: d("2026-10-01"), changes: [{ at: d("2026-10-21"), from: "DOCUMENTS", to: "APPLIED" }, { at: d("2026-11-20"), from: "APPLIED", to: "ADMITTED" }] },
        { track: "A", createdAt: d("2026-11-01"), changes: [{ at: d("2026-11-11"), from: "DOCUMENTS", to: "APPLIED" }] },
      ],
      { from: d("2026-11-01"), to: d("2026-11-30") },
    );
    expect(res).toEqual([
      { stage: "DOCUMENTS", avgDays: 10, n: 1 },
      { stage: "APPLIED", avgDays: 30, n: 1 },
    ]);
  });
  it("top counts and range parsing", () => {
    expect(topCounts(["a", "b", "a", "c", "b", "a"], 2)).toEqual([{ label: "a", count: 3 }, { label: "b", count: 2 }]);
    const r = parseRange({ from: "2026-11-30", to: "2026-11-01", track: "B" }, d("2026-12-01"));
    expect(r.track).toBe("B");
    expect(r.from < r.to).toBe(true);
    expect(parseRange({ from: "nonsense" }, d("2026-12-01")).track).toBeUndefined();
  });
  it("CSV quotes cells and neutralises formulas", () => {
    const csv = reportCsv({
      range: { from: d("2026-11-01"), to: d("2026-11-30") },
      funnel: [],
      aiShare: [],
      humanMinutes: [],
      returnReasons: [{ label: '=HYPERLINK("x")', count: 1 }, { label: "a,b", count: 2 }],
      timePerStage: [],
      revenue: [],
    } as unknown as Report);
    expect(csv).toContain(`return_reason,"'=HYPERLINK(""x"")",1,`);
    expect(csv).toContain('return_reason,"a,b",2,');
  });
});

describe("admin", () => {
  it("keeps the stored value's type", () => {
    expect(coerceConfigValue(1308.39, "1310,5")).toBe(1310.5);
    expect(coerceConfigValue(true, "false")).toBe(false);
    expect(coerceConfigValue("x", " y ")).toBe("y");
    expect(() => coerceConfigValue(1, "abc")).toThrow();
    expect(() => coerceConfigValue(true, "yes")).toThrow();
  });
  it("builds call slots in Vienna time", () => {
    const winter = slotStarts("2027-01-11", "09:00", "10:00", 15);
    expect(winter.map((s) => s.toISOString())).toEqual(["2027-01-11T08:00:00.000Z", "2027-01-11T08:15:00.000Z", "2027-01-11T08:30:00.000Z", "2027-01-11T08:45:00.000Z"]);
    expect(slotStarts("2027-07-12", "09:00", "10:00", 60)[0]!.toISOString()).toBe("2027-07-12T07:00:00.000Z");
    expect(() => slotStarts("12.01.2027", "09:00", "10:00", 15)).toThrow();
  });
});
