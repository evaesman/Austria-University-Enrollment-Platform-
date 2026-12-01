/** Agent working hours, stored as { days: [1..7 (Mon..Sun)], start: "09:00", end: "17:00", tz: "Europe/Vienna" }. */
export type WorkingHours = { days: number[]; start: string; end: string; tz: string };

export const DEFAULT_HOURS: WorkingHours = { days: [1, 2, 3, 4, 5], start: "09:00", end: "17:00", tz: "Europe/Vienna" };

export function parseWorkingHours(v: unknown): WorkingHours {
  const o = (v ?? {}) as Partial<WorkingHours>;
  return {
    days: Array.isArray(o.days) && o.days.length ? o.days.map(Number) : DEFAULT_HOURS.days,
    start: typeof o.start === "string" ? o.start : DEFAULT_HOURS.start,
    end: typeof o.end === "string" ? o.end : DEFAULT_HOURS.end,
    tz: typeof o.tz === "string" ? o.tz : DEFAULT_HOURS.tz,
  };
}

/** Weekday (1 = Monday) and minutes since midnight of `at` in time zone `tz`. */
function localParts(at: Date, tz: string) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const day = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(get("weekday")) + 1;
  return { day, minutes: Number(get("hour")) * 60 + Number(get("minute")) };
}

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + (m || 0);
};

export function isWithinWorkingHours(hours: WorkingHours, at = new Date()): boolean {
  const { day, minutes } = localParts(at, hours.tz);
  return hours.days.includes(day) && minutes >= toMin(hours.start) && minutes < toMin(hours.end);
}

/**
 * The moment in UTC when `hhmm` happens on the same calendar day as `at` in `tz`.
 * Used to show Vienna working hours in the student's own time zone.
 */
export function zonedTimeToday(hhmm: string, tz: string, at = new Date()): Date {
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
  const [y, mo, d] = ymd.split("-").map(Number);
  const [h, m] = hhmm.split(":").map(Number);
  const guess = new Date(Date.UTC(y, mo - 1, d, h, m || 0));
  const p = localParts(guess, tz);
  const diff = p.minutes - (h * 60 + (m || 0));
  // Normalise across midnight (offsets are within ±14h).
  const adj = diff > 720 ? diff - 1440 : diff < -720 ? diff + 1440 : diff;
  return new Date(guess.getTime() - adj * 60_000);
}
