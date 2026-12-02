import { describe, expect, it } from "vitest";
import { QUESTIONS, answersSchema, matchPrograms, scoreFields, suggestedFields, type ProgramForMatch } from "@/server/quiz/quiz";
import { buildIcs, icsText } from "@/lib/ics";
import { finderWhere, parseFinder } from "@/server/programs/finder";
import { plainText } from "@/lib/plain-text";
import { legalDoc } from "@/content/legal";
import { guideFilterSchema } from "@/server/content/guides";

const CS = {
  level: "BACHELOR", language: "DE", german: "A", budget: "LOW", city: "Vienna",
  subjects: ["math", "informatics"], enjoy: "puzzles", strengths: ["logic"], workplace: "computer", career: "tech", project: "app",
};

describe("quiz", () => {
  it("validates: every question answered, known options, max picks", () => {
    expect(answersSchema.safeParse(CS).success).toBe(true);
    expect(answersSchema.safeParse({ ...CS, career: undefined }).success).toBe(false);
    expect(answersSchema.safeParse({ ...CS, enjoy: "flying" }).success).toBe(false);
    expect(answersSchema.safeParse({ ...CS, subjects: ["math", "physics", "art", "history"] }).success).toBe(false);
    expect(answersSchema.safeParse({ ...CS, enjoy: ["puzzles", "nature"] }).success).toBe(false);
  });

  it("scores fields from interest questions only, ties in a fixed order", () => {
    expect(suggestedFields(CS)[0]).toBe("computer_science");
    const healthy = { ...CS, subjects: ["biology"], enjoy: "caring", strengths: ["empathy"], workplace: "withPeople", career: "health", project: "experiment" };
    expect(suggestedFields(healthy)[0]).toBe("medicine");
    // Practical answers don't move the scores.
    expect(scoreFields({ ...CS, city: "Graz", budget: "HIGH" })).toEqual(scoreFields(CS));
    expect(QUESTIONS.filter((q) => q.scoring)).toHaveLength(6);
  });

  it("matches programs by level, field and language, with reasons", () => {
    const P = (id: string, field: string, language: ProgramForMatch["language"], city: string, degree: ProgramForMatch["degree"] = "BACHELOR"): ProgramForMatch => ({ id, field, degree, language, germanRequired: "C1", city });
    const programs = [P("de-vie", "computer_science", "DE", "Vienna"), P("en-linz", "computer_science", "EN", "Linz"), P("ma", "computer_science", "DE", "Vienna", "MASTER"), P("bio", "natural_sciences", "DE", "Graz"), P("mix", "computer_science", "DE_EN", "Graz")];
    const m = matchPrograms(CS, programs);
    expect(m.map((x) => x.programId)).toEqual(["de-vie", "mix"]); // German wanted: no EN-only, no master
    expect(m[0]!.reasons).toEqual(["field", "germanPrep", "city", "budgetVienna"]);
    expect(m[1]!.reasons).toContain("bilingual");
    const en = matchPrograms({ ...CS, language: "EN", city: "ANY", german: "C" }, programs);
    expect(en.map((x) => x.programId)).toEqual(["en-linz", "mix"]);
  });
});

describe("ics", () => {
  const e = { uid: "booking-1@x", sequence: 0, start: new Date("2027-01-10T09:00:00Z"), end: new Date("2027-01-10T09:15:00Z"), summary: "Call; with, us", description: "Line 1\nLine 2 " + "x".repeat(120), organizerEmail: "no-reply@example.eu", attendeeEmail: "a@b.c" };
  it("builds a REQUEST with UTC times, escapes text and folds long lines", () => {
    const ics = buildIcs(e, new Date("2026-12-02T10:00:00Z"));
    expect(ics).toContain("METHOD:REQUEST");
    expect(ics).toContain("DTSTART:20270110T090000Z");
    expect(ics).toContain("DTEND:20270110T091500Z");
    expect(ics).toContain("SUMMARY:Call\; with\\, us");
    expect(ics.split("\r\n").every((l) => Buffer.byteLength(l) <= 75)).toBe(true);
    expect(ics.endsWith("\r\n")).toBe(true);
  });
  it("cancels with the same UID", () => {
    const ics = buildIcs({ ...e, sequence: 2, cancelled: true });
    expect(ics).toContain("METHOD:CANCEL");
    expect(ics).toContain("STATUS:CANCELLED");
    expect(ics).toContain("SEQUENCE:2");
    expect(ics).toContain("UID:booking-1@x");
  });
  it("escapes backslashes and newlines", () => expect(icsText("a\\b\nc")).toBe("a\\\\b\\nc"));
});

describe("program finder", () => {
  it("parses filters leniently", () => {
    expect(parseFinder({ field: "medicine", degree: "PHD", page: "-3", city: "Graz" })).toEqual({ q: undefined, field: "medicine", degree: undefined, language: undefined, city: "Graz", page: 1 });
  });
  it("English also matches bilingual programs; search covers names and universities", () => {
    expect(finderWhere({ language: "EN", page: 1 })).toEqual({ AND: [{ language: { in: ["EN", "DE_EN"] } }] });
    const w = finderWhere({ q: "data", page: 1 }, ["p1"]);
    expect(JSON.stringify(w)).toContain('"in":["p1"]');
    expect(finderWhere({ page: 1 })).toEqual({});
  });
});

describe("free checklist PDF text", () => {
  it("strips markdown but keeps snake_case and link targets", () => {
    expect(plainText("Upload **one PDF**, see [site](https://a.b), keep snake_case")).toBe("Upload one PDF, see site (https://a.b), keep snake_case");
  });
});

describe("legal drafts", () => {
  it("fill company placeholders in every language", () => {
    for (const l of ["en", "de", "ru", "uk"]) {
      for (const p of ["imprint", "privacy", "terms"] as const) {
        const d = legalDoc(p, l);
        expect(JSON.stringify(d)).not.toMatch(/\{(name|address|email|vatId|register|graceDays)\}/);
        expect(d.sections.length).toBeGreaterThan(3);
      }
    }
    expect(legalDoc("privacy", "en").sections.some((s) => s.id === "cookies")).toBe(true);
  });
});

describe("guides filter", () => {
  it("ignores unknown values", () => expect(guideFilterSchema.parse({ track: "C", citizenship: "UA", q: " visa " })).toEqual({ track: undefined, citizenship: "UA", q: "visa" }));
});

describe("Erasmus semester choice", async () => {
  const { defaultTargetSemester, upcomingSemesters } = await import("@/lib/semester");
  it("skips semesters whose Mobility Online round has closed", () => {
    const now = new Date("2026-12-02T10:00:00Z");
    expect(defaultTargetSemester(now, "A")).toBe("2027S");
    expect(defaultTargetSemester(now, "B")).toBe("2027W"); // 2027S closed on 5 Oct 2026
    expect(upcomingSemesters(now, 2, "B")).toEqual(["2027W", "2028S"]);
    expect(defaultTargetSemester(new Date("2026-09-01T00:00:00Z"), "B")).toBe("2027S");
  });
});
