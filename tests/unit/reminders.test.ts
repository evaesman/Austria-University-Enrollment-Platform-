import { describe, expect, it } from "vitest";
import { reminderSchedule, targetDate } from "@/server/jobs/reminders";

const DAY = 86_400_000;

describe("deadline reminders", () => {
  const d = { dueAt: new Date("2027-03-05T12:00:00Z"), bufferDays: 14 };

  it("targets dueAt minus the buffer", () => {
    expect(targetDate(d).toISOString()).toBe("2027-02-19T12:00:00.000Z");
  });

  it("schedules 14, 7, 3 and 1 days before the target", () => {
    const s = reminderSchedule(d, new Date("2026-12-01T00:00:00Z"));
    expect(s.map((r) => r.days)).toEqual([14, 7, 3, 1]);
    expect(s.map((r) => r.sendAt.toISOString().slice(0, 10))).toEqual(["2027-02-05", "2027-02-12", "2027-02-16", "2027-02-18"]);
  });

  it("drops reminders whose time has passed", () => {
    const now = new Date(targetDate(d).getTime() - 5 * DAY);
    expect(reminderSchedule(d, now).map((r) => r.days)).toEqual([3, 1]);
  });

  it("has nothing left after the target date", () => {
    expect(reminderSchedule(d, new Date("2027-02-20T00:00:00Z"))).toEqual([]);
  });
});
