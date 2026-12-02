/** Semester codes: "2026W" = winter semester 2026/27 (starts 1 Oct 2026), "2027S" = summer 2027 (starts 1 Mar 2027). */
export function semesterStart(code: string): Date {
  const m = /^(\d{4})([WS])$/.exec(code);
  if (!m) throw new Error(`Bad semester code: ${code}`);
  const year = Number(m[1]);
  return m[2] === "W" ? new Date(Date.UTC(year, 9, 1)) : new Date(Date.UTC(year, 2, 1));
}

export function semesterEnd(code: string): Date {
  const m = /^(\d{4})([WS])$/.exec(code)!;
  const year = Number(m[1]);
  return m[2] === "W" ? new Date(Date.UTC(year + 1, 1, 28)) : new Date(Date.UTC(year, 8, 30));
}

/** Mobility Online deadlines at Uni Wien: main round 5 March (for the next winter/summer), second round 5 October (summer). */
export function mobilityOnlineDeadline(semester: string): Date {
  const m = /^(\d{4})([WS])$/.exec(semester)!;
  const year = Number(m[1]);
  return m[2] === "W" ? new Date(Date.UTC(year, 2, 5)) : new Date(Date.UTC(year - 1, 9, 5));
}

/** Whether a semester can still be chosen: Track B needs its Mobility Online round to be open. */
function stillOpen(code: string, now: Date, track: "A" | "B"): boolean {
  if (semesterStart(code).getTime() <= now.getTime()) return false;
  return track === "A" || mobilityOnlineDeadline(code).getTime() > now.getTime();
}

/**
 * The default target semester. Track A: the next semester whose start is at least ~3 months away.
 * Track B: the first semester whose Mobility Online round has not closed yet.
 */
export function defaultTargetSemester(now = new Date(), track: "A" | "B" = "A"): string {
  const candidates: string[] = [];
  for (let y = now.getUTCFullYear(); y <= now.getUTCFullYear() + 2; y++) candidates.push(`${y}S`, `${y}W`);
  if (track === "B") return candidates.find((c) => stillOpen(c, now, "B"))!;
  const minStart = now.getTime() + 80 * 86_400_000;
  return candidates.find((c) => semesterStart(c).getTime() >= minStart)!;
}

export function upcomingSemesters(now = new Date(), count = 4, track: "A" | "B" = "A"): string[] {
  const out: string[] = [];
  for (let y = now.getUTCFullYear() - 1; y <= now.getUTCFullYear() + 3 && out.length < count; y++) {
    for (const s of ["S", "W"]) {
      const code = `${y}${s}`;
      if (stillOpen(code, now, track) && out.length < count) out.push(code);
    }
  }
  return out;
}

export function semesterLabel(code: string, locale: string): string {
  const m = /^(\d{4})([WS])$/.exec(code);
  if (!m) return code;
  const y = Number(m[1]);
  const labels: Record<string, [string, string]> = {
    en: ["Winter semester", "Summer semester"],
    de: ["Wintersemester", "Sommersemester"],
    ru: ["Зимний семестр", "Летний семестр"],
    uk: ["Зимовий семестр", "Літній семестр"],
  };
  const [w, s] = labels[locale] ?? labels.en!;
  return m[2] === "W" ? `${w} ${y}/${String(y + 1).slice(2)}` : `${s} ${y}`;
}
