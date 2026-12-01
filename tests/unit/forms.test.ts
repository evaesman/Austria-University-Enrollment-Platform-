import { describe, expect, it } from "vitest";
import { ageOn, requiredFunds } from "@/server/forms/funds";
import { FORM_DEFS, missingRequired } from "@/server/forms/definitions";
import { mockPrefill } from "@/providers/ai/mock-prefill";

const cfg = { monthlyUnder24: 722.58, monthly24plus: 1308.39, rentThreshold: 386.43 };

describe("proof-of-funds calculator", () => {
  it("computes age at semester start", () => {
    expect(ageOn(new Date("2003-03-01"), new Date("2027-03-01"))).toBe(24);
    expect(ageOn(new Date("2003-03-02"), new Date("2027-03-01"))).toBe(23);
  });
  it("uses the under-24 amount and no rent extra below the threshold", () => {
    const r = requiredFunds(cfg, new Date("2008-04-12"), new Date("2027-03-01"), 350);
    expect(r).toEqual({ age: 18, monthly: 722.58, months: 12, rentExtraMonthly: 0, total: 8670.96 });
  });
  it("adds rent above the threshold for students 24+", () => {
    const r = requiredFunds(cfg, new Date("1999-09-03"), new Date("2027-03-01"), 500);
    expect(r.monthly).toBe(1308.39);
    expect(r.rentExtraMonthly).toBe(113.57);
    expect(r.total).toBe(17063.52);
  });
});

describe("forms", () => {
  it("every form kind is defined once with unique field keys", () => {
    const kinds = FORM_DEFS.map((d) => d.kind);
    expect(new Set(kinds).size).toBe(kinds.length);
    for (const d of FORM_DEFS) expect(new Set(d.fields.map((f) => f.key)).size).toBe(d.fields.length);
  });
  it("pre-fills from profile and documents and marks the source", () => {
    const def = FORM_DEFS.find((d) => d.kind === "RESIDENCE_PERMIT")!;
    const out = mockPrefill({
      kind: "RESIDENCE_PERMIT",
      fields: def.fields.map((f) => f.key),
      profile: { passportName: "PETROV IVAN", dateOfBirth: "2008-04-12", citizenship: "RU", email: "ivan@example.com", educationLevel: "SCHOOL_11Y", germanLevel: "A2", englishLevel: "B1", homeUniversity: null, programAtHome: null, ectsCompleted: null },
      caseInfo: { university: "Universität Wien", program: "Computer Science (BSc)", semester: "2027S", hostUniversity: null },
      documents: [{ type: "PASSPORT", fullNameLatin: "PETROV IVAN", dateOfBirth: "2008-04-12", expiryDate: "2031-01-01", issueDate: "2021-01-01" }],
    });
    expect(out.surname).toEqual({ value: "PETROV", source: "profile.passportName" });
    expect(out.givenNames.value).toBe("IVAN");
    expect(out.passportExpiry).toEqual({ value: "2031-01-01", source: "document:PASSPORT" });
    expect(out.university.value).toBe("Universität Wien");
    expect(out.monthlyRent).toBeUndefined();
    const data = { fields: Object.fromEntries(Object.entries(out).map(([k, v]) => [k, { ...v, prefilled: true, edited: false }])) };
    expect(missingRequired(def, data)).toEqual(["monthlyRent", "insurance", "availableFunds"]);
  });
});
