import type { CaseStage, FormKind, Track } from "@prisma/client";

/**
 * Form definitions (S6). Each field says where a pre-fill may come from; labels live in i18n
 * under `forms.fields.<key>`. The student always checks and submits the real form themselves.
 */
export type FieldType = "text" | "date" | "number" | "select" | "textarea" | "email";
export type FieldDef = {
  key: string;
  type: FieldType;
  required?: boolean;
  options?: string[];
  /** Read-only: computed (e.g. by the funds calculator). */
  computed?: boolean;
};

export type FormDef = {
  kind: FormKind;
  track: Track;
  /** Checklist rule keys this form belongs to; the form is offered when one of them is on the checklist. */
  ruleKeys: string[];
  /** Stage the case moves to when the student says they submitted it (forward only). */
  stageOnSubmit: CaseStage | null;
  fields: FieldDef[];
};

const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
const person: FieldDef[] = [
  { key: "surname", type: "text", required: true },
  { key: "givenNames", type: "text", required: true },
  { key: "dateOfBirth", type: "date", required: true },
  { key: "citizenship", type: "text", required: true },
  { key: "email", type: "email", required: true },
  { key: "phone", type: "text" },
];

export const FORM_DEFS: FormDef[] = [
  {
    kind: "UNI_APPLICATION",
    track: "A",
    ruleKeys: ["A.application.univie", "A.application.other"],
    stageOnSubmit: "APPLIED",
    fields: [
      ...person,
      { key: "university", type: "text", required: true },
      { key: "program", type: "text", required: true },
      { key: "semester", type: "text", required: true },
      { key: "educationLevel", type: "select", required: true, options: ["SCHOOL_11Y", "COLLEGE_SPO", "BACHELOR", "SPECIALIST", "MASTER"] },
      { key: "qualificationDate", type: "date" },
      { key: "germanLevel", type: "select", options: LEVELS },
      { key: "englishLevel", type: "select", options: LEVELS },
      { key: "homeAddress", type: "textarea", required: true },
    ],
  },
  {
    kind: "RESIDENCE_PERMIT",
    track: "A",
    ruleKeys: ["A.ru.permit", "A.ua.permit_route"],
    stageOnSubmit: "PERMIT",
    fields: [
      ...person,
      { key: "passportExpiry", type: "date", required: true },
      { key: "university", type: "text", required: true },
      { key: "program", type: "text", required: true },
      { key: "semester", type: "text", required: true },
      { key: "addressInAustria", type: "textarea" },
      { key: "monthlyRent", type: "number", required: true },
      { key: "insurance", type: "select", required: true, options: ["OEGK_SELF", "PRIVATE"] },
      { key: "requiredFunds", type: "number", computed: true },
      { key: "availableFunds", type: "number", required: true },
    ],
  },
  {
    kind: "ERASMUS_HOME_APPLICATION",
    track: "B",
    ruleKeys: ["B.mobility_online"],
    stageOnSubmit: null,
    fields: [
      ...person,
      { key: "homeUniversity", type: "text", required: true },
      { key: "programAtHome", type: "text", required: true },
      { key: "ectsCompleted", type: "number", required: true },
      { key: "hostUniversity", type: "text", required: true },
      { key: "semester", type: "text", required: true },
      { key: "languageOfInstruction", type: "select", options: ["EN", "DE", "OTHER"] },
      { key: "languageLevel", type: "select", options: LEVELS },
      { key: "motivation", type: "textarea", required: true },
    ],
  },
  {
    kind: "HOST_APPLICATION",
    track: "B",
    ruleKeys: ["B.host_application"],
    stageOnSubmit: null,
    fields: [
      ...person,
      { key: "homeUniversity", type: "text", required: true },
      { key: "hostUniversity", type: "text", required: true },
      { key: "semester", type: "text", required: true },
      { key: "languageLevel", type: "select", options: LEVELS },
      { key: "accommodationNeeded", type: "select", options: ["YES", "NO"] },
    ],
  },
  {
    kind: "LEARNING_AGREEMENT",
    track: "B",
    ruleKeys: ["B.learning_agreement"],
    stageOnSubmit: "LEARNING_AGREEMENT",
    fields: [
      { key: "surname", type: "text", required: true },
      { key: "givenNames", type: "text", required: true },
      { key: "homeUniversity", type: "text", required: true },
      { key: "hostUniversity", type: "text", required: true },
      { key: "semester", type: "text", required: true },
      { key: "courses", type: "textarea", required: true },
      { key: "totalEcts", type: "number", required: true },
    ],
  },
];

export function formDef(kind: FormKind): FormDef {
  return FORM_DEFS.find((d) => d.kind === kind)!;
}

export type FieldValue = { value: string; source: string | null; prefilled: boolean; edited: boolean };
export type FormData = { fields: Record<string, FieldValue> };

/** Required fields still empty (computed fields excluded). */
export function missingRequired(def: FormDef, data: FormData): string[] {
  return def.fields.filter((f) => f.required && !f.computed && !String(data.fields[f.key]?.value ?? "").trim()).map((f) => f.key);
}
