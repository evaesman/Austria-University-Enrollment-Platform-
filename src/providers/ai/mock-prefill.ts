import type { PrefillInput, PrefillOutput } from "./types";

/** Split "SURNAME GIVEN NAMES" (passport order). Hyphenated surnames stay together. */
export function splitPassportName(name: string | null | undefined): { surname: string; given: string } | null {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return null;
  return { surname: parts[0]!, given: parts.slice(1).join(" ") };
}

/**
 * Deterministic pre-fill (mock provider): maps profile, case and extracted document data onto the
 * form's fields and records where each value came from. Fields it can't fill are left out.
 */
export function mockPrefill(input: PrefillInput): PrefillOutput {
  const out: PrefillOutput = {};
  const set = (key: string, value: string | number | null | undefined, source: string) => {
    if (!input.fields.includes(key) || value === null || value === undefined || value === "") return;
    out[key] = { value: String(value), source };
  };
  const passport = input.documents.find((d) => d.type === "PASSPORT");
  const fromProfile = splitPassportName(input.profile.passportName);
  const fromPassport = splitPassportName(passport?.fullNameLatin);
  const name = fromProfile ?? fromPassport;
  const nameSource = fromProfile ? "profile.passportName" : "document:PASSPORT";
  set("surname", name?.surname, nameSource);
  set("givenNames", name?.given, nameSource);
  set("dateOfBirth", input.profile.dateOfBirth ?? passport?.dateOfBirth, input.profile.dateOfBirth ? "profile.dateOfBirth" : "document:PASSPORT");
  set("citizenship", input.profile.citizenship, "profile.citizenship");
  set("email", input.profile.email, "account.email");
  set("passportExpiry", passport?.expiryDate, "document:PASSPORT");
  set("educationLevel", input.profile.educationLevel, "profile.educationLevel");
  const qual = input.documents.find((d) => d.type === "DIPLOMA" || d.type === "SCHOOL_CERTIFICATE");
  set("qualificationDate", qual?.issueDate, `document:${qual?.type}`);
  set("germanLevel", input.profile.germanLevel, "profile.germanLevel");
  set("englishLevel", input.profile.englishLevel, "profile.englishLevel");
  set("languageLevel", input.profile.englishLevel, "profile.englishLevel");
  set("university", input.caseInfo.university, "case.target");
  set("program", input.caseInfo.program, "case.target");
  set("semester", input.caseInfo.semester, "case.targetSemester");
  set("hostUniversity", input.caseInfo.hostUniversity, "case.target");
  set("homeUniversity", input.profile.homeUniversity, "profile.homeUniversity");
  set("programAtHome", input.profile.programAtHome, "profile.programAtHome");
  set("ectsCompleted", input.profile.ectsCompleted, "profile.ectsCompleted");
  return out;
}
