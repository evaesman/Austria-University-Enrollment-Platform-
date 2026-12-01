import { describe, it, expect } from "vitest";
import { evaluateCondition, evaluateRules, diffChecklist, diffSummary, interpolate, type ExistingItem } from "@/server/rules/evaluate";
import { SEED_RULES } from "@/server/rules/seed-rules";
import { conditionSchema, producesSchema, type CaseFacts, type RuleInput } from "@/server/rules/types";
import { mobilityOnlineDeadline, buildAnchors } from "@/server/rules/service";

const rules: RuleInput[] = SEED_RULES.map((r) => ({ ...r, version: 1 }));

const ruBachelorDeA2: CaseFacts = {
  track: "A", citizenship: "RU", protectionStatus: "NONE", educationLevel: "SCHOOL_11Y", yearsOfUniversityStudy: 0,
  targetDegree: "BACHELOR", programLanguage: "DE", germanLevel: "A2", englishLevel: "B1", universityKey: "univie",
  ageAtSemesterStart: 19, targetSemester: "2027W", currentCountry: "RU", nameMismatch: false, uaTuitionWaiverActive: true,
};
const ruMasterEn: CaseFacts = {
  ...ruBachelorDeA2, educationLevel: "BACHELOR", yearsOfUniversityStudy: 4, targetDegree: "MASTER", programLanguage: "EN",
  germanLevel: "A1", englishLevel: "C1", universityKey: "tuwien", ageAtSemesterStart: 27,
};
const uaDisplaced: CaseFacts = {
  ...ruBachelorDeA2, citizenship: "UA", protectionStatus: "UA_DISPLACED_BLUE_CARD", currentCountry: "AT", germanLevel: "B1",
};
const uaNoStatusAbroad: CaseFacts = { ...uaDisplaced, protectionStatus: "NONE", currentCountry: "UA" };
const erasmus: CaseFacts = {
  track: "B", citizenship: "UA", protectionStatus: "NONE", educationLevel: "SCHOOL_11Y", yearsOfUniversityStudy: 2,
  homeUniversityKey: "univie", ageAtSemesterStart: 24, targetSemester: "2027W", currentCountry: "AT",
};

const keys = (f: CaseFacts) => evaluateRules(f, rules).map((d) => d.ruleKey);

describe("seed rules are valid", () => {
  it("every rule has a valid condition and produces block", () => {
    for (const r of SEED_RULES) {
      expect(conditionSchema.safeParse(r.conditions).success, r.key).toBe(true);
      expect(producesSchema.safeParse(r.produces).success, r.key).toBe(true);
    }
  });
  it("every rule has text in all 4 languages and a source URL", () => {
    for (const r of SEED_RULES) {
      for (const l of ["en", "ru", "uk", "de"] as const) {
        expect(r.title[l], `${r.key} title ${l}`).toBeTruthy();
        expect(r.description[l], `${r.key} description ${l}`).toBeTruthy();
      }
      expect(r.sourceUrl).toMatch(/^https:\/\//);
    }
  });
  it("rule keys are unique", () => expect(new Set(SEED_RULES.map((r) => r.key)).size).toBe(SEED_RULES.length));
});

describe("condition grammar", () => {
  const f = ruBachelorDeA2;
  it("eq / neq", () => {
    expect(evaluateCondition({ fact: "citizenship", op: "eq", value: "RU" }, f)).toBe(true);
    expect(evaluateCondition({ fact: "citizenship", op: "neq", value: "RU" }, f)).toBe(false);
  });
  it("in", () => expect(evaluateCondition({ fact: "germanLevel", op: "in", value: ["A1", "A2"] }, f)).toBe(true));
  it("gte / lte with numbers only", () => {
    expect(evaluateCondition({ fact: "yearsOfUniversityStudy", op: "gte", value: 1 }, f)).toBe(false);
    expect(evaluateCondition({ fact: "ageAtSemesterStart", op: "lte", value: 23 }, f)).toBe(true);
    expect(evaluateCondition({ fact: "germanLevel", op: "gte", value: 1 }, f)).toBe(false);
  });
  it("exists / exists:false", () => {
    expect(evaluateCondition({ fact: "universityKey", op: "exists" }, f)).toBe(true);
    expect(evaluateCondition({ fact: "homeUniversityKey", op: "exists" }, f)).toBe(false);
    expect(evaluateCondition({ fact: "homeUniversityKey", op: "exists", value: false }, f)).toBe(true);
  });
  it("all / any / not nest", () => {
    expect(evaluateCondition({ all: [{ any: [{ fact: "track", op: "eq", value: "B" }, { fact: "citizenship", op: "eq", value: "RU" }] }, { not: { fact: "nameMismatch", op: "eq", value: true } }] }, f)).toBe(true);
    expect(evaluateCondition({ all: [] }, f)).toBe(true);
    expect(evaluateCondition({ any: [] }, f)).toBe(false);
  });
});

describe("Track A: Russian bachelor's applicant, German program, A2", () => {
  const k = keys(ruBachelorDeA2);
  it("passport", () => expect(k).toContain("A.passport"));
  it("school certificate, apostille and translation", () => {
    expect(k).toContain("A.school.certificate");
    expect(k).toContain("A.school.apostille");
    expect(k).toContain("A.school.translation");
  });
  it("2 supplementary exams with an 11-year certificate", () => expect(k).toContain("A.school.supplementary_exams"));
  it("VWU + EPD below C1 and a German certificate", () => {
    expect(k).toContain("A.german.vwu");
    expect(k).toContain("A.german.certificate");
  });
  it("A2 reached: no 'below A2' warning", () => expect(k).not.toContain("A.german.below_a2"));
  it("Uni Wien application (not the generic one)", () => {
    expect(k).toContain("A.application.univie");
    expect(k).not.toContain("A.application.other");
  });
  it("residence permit at Embassy Moscow, visa D, criminal record, bank warning", () => {
    for (const key of ["A.ru.permit", "A.ru.visa_d", "A.ru.criminal_record", "A.ru.bank_warning"]) expect(k).toContain(key);
  });
  it("permit documents: funds, insurance, accommodation", () => {
    for (const key of ["A.permit.funds", "A.permit.insurance", "A.permit.accommodation"]) expect(k).toContain(key);
  });
  it("pays tuition, no Ukrainian waiver", () => {
    expect(k).toContain("A.tuition");
    expect(k).not.toContain("A.ua.tuition_waiver");
  });
  it("registers address on arrival", () => expect(k).toContain("A.arrival.registration"));
  it("no master's, English, Ukrainian or Erasmus items", () => {
    for (const key of ["A.master.diploma", "A.english.certificate", "A.ua.displaced.no_permit", "B.mobility_online"]) expect(k).not.toContain(key);
  });
});

describe("Track A: other profiles", () => {
  it("German below A2 adds the warning", () => expect(keys({ ...ruBachelorDeA2, germanLevel: "A1" })).toContain("A.german.below_a2"));
  it("C1 German: no VWU", () => expect(keys({ ...ruBachelorDeA2, germanLevel: "C1" })).not.toContain("A.german.vwu"));
  it("one year of university study: no supplementary exams", () =>
    expect(keys({ ...ruBachelorDeA2, yearsOfUniversityStudy: 1 })).not.toContain("A.school.supplementary_exams"));
  it("college (SPO) graduates: no supplementary exams but still apostille", () => {
    const k = keys({ ...ruBachelorDeA2, educationLevel: "COLLEGE_SPO" });
    expect(k).not.toContain("A.school.supplementary_exams");
    expect(k).toContain("A.school.apostille");
  });
  it("master's: diploma, supplement, equivalence; no school items", () => {
    const k = keys(ruMasterEn);
    for (const key of ["A.master.diploma", "A.master.supplement", "A.master.equivalence", "A.english.certificate"]) expect(k).toContain(key);
    for (const key of ["A.school.certificate", "A.school.supplementary_exams", "A.german.vwu"]) expect(k).not.toContain(key);
  });
  it("other university uses the generic application rule", () => {
    const k = keys(ruMasterEn);
    expect(k).toContain("A.application.other");
    expect(k).not.toContain("A.application.univie");
  });
  it("DE_EN program needs both language certificates", () => {
    const k = keys({ ...ruBachelorDeA2, programLanguage: "DE_EN" });
    expect(k).toContain("A.german.certificate");
    expect(k).toContain("A.english.certificate");
  });
  it("name mismatch adds the name-change certificate", () => {
    expect(keys({ ...ruMasterEn, nameMismatch: true })).toContain("A.name_change");
    expect(keys(ruMasterEn)).not.toContain("A.name_change");
  });
  it("no target program yet: no application or language items", () => {
    const k = keys({ ...ruBachelorDeA2, targetDegree: undefined, programLanguage: undefined, universityKey: undefined });
    expect(k).not.toContain("A.application.univie");
    expect(k).not.toContain("A.application.other");
    expect(k).not.toContain("A.german.vwu");
  });
});

describe("Track A: Ukraine", () => {
  it("displaced (blue card): no residence permit items at all", () => {
    const k = keys(uaDisplaced);
    for (const key of ["A.ru.permit", "A.ua.permit_route", "A.permit.funds", "A.permit.insurance", "A.permit.accommodation", "A.ru.visa_d", "A.ru.criminal_record"]) expect(k).not.toContain(key);
  });
  it("displaced: info, ID card and Meldezettel items", () => {
    const k = keys(uaDisplaced);
    for (const key of ["A.ua.displaced.no_permit", "A.ua.displaced.id", "A.ua.displaced.meldezettel"]) expect(k).toContain(key);
    expect(k).not.toContain("A.arrival.registration");
  });
  it("Ukrainian with waiver active: waiver note instead of tuition", () => {
    const k = keys(uaDisplaced);
    expect(k).toContain("A.ua.tuition_waiver");
    expect(k).not.toContain("A.tuition");
  });
  it("waiver switched off: tuition item comes back", () => {
    const k = keys({ ...uaDisplaced, uaTuitionWaiverActive: false });
    expect(k).toContain("A.tuition");
    expect(k).not.toContain("A.ua.tuition_waiver");
  });
  it("no status and abroad: permit route plus permit documents", () => {
    const k = keys(uaNoStatusAbroad);
    for (const key of ["A.ua.permit_route", "A.permit.funds", "A.permit.insurance", "A.permit.accommodation"]) expect(k).toContain(key);
    expect(k).not.toContain("A.ru.permit");
  });
  it("no status but already in Austria: no permit route item (verify with authority)", () =>
    expect(keys({ ...uaNoStatusAbroad, currentCountry: "AT" })).not.toContain("A.ua.permit_route"));
});

describe("Track B: Erasmus at Uni Wien", () => {
  const k = keys(erasmus);
  it("Mobility Online application", () => expect(k).toContain("B.mobility_online"));
  it("CV, motivation letter, transcript, language certificate", () => {
    for (const key of ["B.cv", "B.motivation", "B.transcript", "B.language_cert"]) expect(k).toContain(key);
  });
  it("learning agreement, host application, grant info, departure", () => {
    for (const key of ["B.learning_agreement", "B.host_application", "B.grant_info", "B.departure"]) expect(k).toContain(key);
  });
  it("no Track A items", () => expect(k.some((x) => x.startsWith("A."))).toBe(false));
  it("other home university: no Mobility Online item", () =>
    expect(keys({ ...erasmus, homeUniversityKey: "tuwien" })).not.toContain("B.mobility_online"));
  it("Mobility Online deadlines: 5 March (winter) and 5 October the year before (summer)", () => {
    expect(mobilityOnlineDeadline("2027W").toISOString().slice(0, 10)).toBe("2027-03-05");
    expect(mobilityOnlineDeadline("2028S").toISOString().slice(0, 10)).toBe("2027-10-05");
  });
});

describe("due dates and buffer", () => {
  const anchors = buildAnchors({
    track: "A", targetSemester: "2027S", targetErasmusPartner: null,
    targetProgram: { applicationWindows: { "2027S": { end: "2027-01-07", admissionEnd: "2027-03-31" } } } as never,
  });
  const drafts = evaluateRules(ruBachelorDeA2, rules, { anchors, bufferDays: 14 });
  const app = drafts.find((d) => d.ruleKey === "A.application.univie")!;
  it("application deadline anchors to the program window end", () =>
    expect(app.officialDueAt?.toISOString().slice(0, 10)).toBe("2027-01-07"));
  it("buffer days are subtracted from the item due date", () =>
    expect(app.dueAt?.toISOString().slice(0, 10)).toBe("2026-12-24"));
  it("offsets apply (apostille 30 days before the deadline)", () => {
    const ap = drafts.find((d) => d.ruleKey === "A.school.apostille")!;
    expect(ap.officialDueAt?.toISOString().slice(0, 10)).toBe("2026-12-08");
  });
  it("missing anchor gives no due date", () => {
    const d = evaluateRules(ruBachelorDeA2, rules, {}).find((x) => x.ruleKey === "A.application.univie")!;
    expect(d.dueAt).toBeNull();
  });
  it("Erasmus application anchors to Mobility Online", () => {
    const b = buildAnchors({ track: "B", targetSemester: "2027W", targetProgram: null, targetErasmusPartner: null });
    const mo = evaluateRules(erasmus, rules, { anchors: b }).find((x) => x.ruleKey === "B.mobility_online")!;
    expect(mo.officialDueAt?.toISOString().slice(0, 10)).toBe("2027-03-05");
  });
  it("interpolates config values into texts", () => {
    expect(interpolate({ en: "Pay €{{tuition}}" }, { tuition: "726.72" }).en).toBe("Pay €726.72");
    expect(interpolate({ en: "Keep {{unknown}}" }, {}).en).toBe("Keep {{unknown}}");
  });
});

describe("diffChecklist", () => {
  const drafts = evaluateRules(ruBachelorDeA2, rules);
  const asExisting = (overrides: Partial<ExistingItem> = {}) =>
    drafts.map((d, i): ExistingItem => ({
      id: `i${i}`, ruleKey: d.ruleKey, ruleVersion: d.ruleVersion, status: "TODO", hasDocuments: false, isCustom: false,
      dueAt: d.dueAt, title: d.title, instructions: d.instructions, category: d.category, requiredDocumentType: d.requiredDocumentType, ...overrides,
    }));
  it("no changes → empty diff", () => expect(diffSummary(diffChecklist(asExisting(), drafts)).isEmpty).toBe(true));
  it("new rule matches → added", () => {
    const after = evaluateRules({ ...ruBachelorDeA2, nameMismatch: true }, rules);
    const d = diffChecklist(asExisting(), after);
    expect(d.added.map((x) => x.ruleKey)).toEqual(["A.name_change"]);
  });
  it("untouched item no longer needed → removed", () => {
    const after = evaluateRules({ ...ruBachelorDeA2, germanLevel: "C1" }, rules);
    const d = diffChecklist(asExisting(), after);
    expect(d.removed.map((x) => x.ruleKey)).toContain("A.german.vwu");
  });
  it("item with progress or documents is never deleted: marked not applicable", () => {
    const existing = asExisting().map((e) => (e.ruleKey === "A.german.vwu" ? { ...e, status: "IN_PROGRESS" } : e.ruleKey === "A.permit.funds" ? { ...e, hasDocuments: true } : e));
    const after = evaluateRules({ ...uaDisplaced, germanLevel: "C1" }, rules);
    const d = diffChecklist(existing, after);
    const na = d.markedNotApplicable.map((x) => x.ruleKey);
    expect(na).toContain("A.german.vwu");
    expect(na).toContain("A.permit.funds");
    expect(d.removed.map((x) => x.ruleKey)).not.toContain("A.german.vwu");
  });
  it("new rule version → changed", () => {
    const bumped = rules.map((r) => (r.key === "A.passport" ? { ...r, version: 2 } : r));
    const d = diffChecklist(asExisting(), evaluateRules(ruBachelorDeA2, bumped));
    expect(d.changed.map((c) => c.draft.ruleKey)).toEqual(["A.passport"]);
  });
  it("custom items are left alone", () => {
    const existing = [...asExisting(), { ...asExisting()[0]!, id: "custom", ruleKey: null, isCustom: true }];
    const d = diffChecklist(existing, drafts);
    expect(diffSummary(d).isEmpty).toBe(true);
  });
});
