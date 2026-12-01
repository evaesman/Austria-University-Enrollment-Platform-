import type { Prisma } from "@prisma/client";

const CHECKED = new Date("2026-12-01T00:00:00Z");

/** Uni Wien non-EU windows from the spec (section 8.2). Others are marked verify: true. */
export const UNIVIE_WINDOWS = {
  "2026W": { start: "2026-06-22", end: "2026-08-03", admissionStart: "2026-07-13", admissionEnd: "2026-10-31" },
  "2027S": { start: "2026-11-16", end: "2027-01-07", admissionStart: "2027-01-11", admissionEnd: "2027-03-31" },
};

const GENERIC_WINDOWS = {
  // VERIFY: generic placeholders until each university's calendar is checked by the rules owner.
  "2026W": { start: "2026-06-01", end: "2026-07-31", admissionEnd: "2026-10-31", verify: true },
  "2027S": { start: "2026-11-15", end: "2027-01-15", admissionEnd: "2027-03-31", verify: true },
};

export const universities: Prisma.UniversityCreateInput[] = [
  { key: "univie", name: "Universität Wien", city: "Vienna", type: "UNIVERSITY", website: "https://www.univie.ac.at", admissionsUrl: "https://studieren.univie.ac.at/en/", config: { nonEuWindows: UNIVIE_WINDOWS, sourceUrl: "https://studieren.univie.ac.at/en/admission-procedure/deadlines/" } },
  { key: "tuwien", name: "TU Wien", city: "Vienna", type: "UNIVERSITY", website: "https://www.tuwien.at", admissionsUrl: "https://www.tuwien.at/en/studies/admission", config: { nonEuWindows: GENERIC_WINDOWS, sourceUrl: "https://www.tuwien.at/en/studies/academic-calendar" } },
  { key: "meduniwien", name: "Medizinische Universität Wien", city: "Vienna", type: "UNIVERSITY", website: "https://www.meduniwien.ac.at", admissionsUrl: "https://www.meduniwien.ac.at/web/en/studierende/", config: { nonEuWindows: GENERIC_WINDOWS, sourceUrl: "https://www.meduniwien.ac.at/web/en/studierende/" } },
  { key: "wu", name: "WU Vienna University of Economics and Business", city: "Vienna", type: "UNIVERSITY", website: "https://www.wu.ac.at", admissionsUrl: "https://www.wu.ac.at/en/programs/application", config: { nonEuWindows: GENERIC_WINDOWS } },
  { key: "unigraz", name: "Universität Graz", city: "Graz", type: "UNIVERSITY", website: "https://www.uni-graz.at", admissionsUrl: "https://www.uni-graz.at/en/studying/", config: { nonEuWindows: GENERIC_WINDOWS } },
  { key: "uibk", name: "Universität Innsbruck", city: "Innsbruck", type: "UNIVERSITY", website: "https://www.uibk.ac.at", admissionsUrl: "https://www.uibk.ac.at/en/studies/", config: { nonEuWindows: GENERIC_WINDOWS } },
  { key: "jku", name: "Johannes Kepler Universität Linz", city: "Linz", type: "UNIVERSITY", website: "https://www.jku.at", admissionsUrl: "https://www.jku.at/en/studying/", config: { nonEuWindows: GENERIC_WINDOWS } },
  { key: "plus", name: "Universität Salzburg", city: "Salzburg", type: "UNIVERSITY", website: "https://www.plus.ac.at", admissionsUrl: "https://www.plus.ac.at/en/studies/", config: { nonEuWindows: GENERIC_WINDOWS } },
  { key: "technikum", name: "FH Technikum Wien", city: "Vienna", type: "FH", website: "https://www.technikum-wien.at", admissionsUrl: "https://www.technikum-wien.at/en/", config: { nonEuWindows: GENERIC_WINDOWS } },
];

type P = {
  key: string; uni: string; name: Record<"en" | "de" | "ru" | "uk", string>; degree: "BACHELOR" | "MASTER";
  language: "DE" | "EN" | "DE_EN"; field: string; de?: string; en?: string; url: string;
};

const L = (en: string, de: string, ru: string, uk: string) => ({ en, de, ru, uk });

export const programs: P[] = [
  { key: "univie-ba-cs", uni: "univie", name: L("Computer Science (BSc)", "Informatik (BSc)", "Информатика (бакалавриат)", "Інформатика (бакалаврат)"), degree: "BACHELOR", language: "DE", field: "computer_science", de: "C1", url: "https://studieren.univie.ac.at/en/degree-programmes/" },
  { key: "univie-ba-psych", uni: "univie", name: L("Psychology (BSc)", "Psychologie (BSc)", "Психология (бакалавриат)", "Психологія (бакалаврат)"), degree: "BACHELOR", language: "DE", field: "psychology", de: "C1", url: "https://studieren.univie.ac.at/en/degree-programmes/" },
  { key: "univie-ba-econ", uni: "univie", name: L("Economics (BSc)", "Volkswirtschaftslehre (BSc)", "Экономика (бакалавриат)", "Економіка (бакалаврат)"), degree: "BACHELOR", language: "DE", field: "economics", de: "C1", url: "https://studieren.univie.ac.at/en/degree-programmes/" },
  { key: "univie-ba-intl", uni: "univie", name: L("International Development (BA)", "Internationale Entwicklung (BA)", "Международное развитие (бакалавриат)", "Міжнародний розвиток (бакалаврат)"), degree: "BACHELOR", language: "DE", field: "social_sciences", de: "C1", url: "https://studieren.univie.ac.at/en/degree-programmes/" },
  { key: "univie-ba-music", uni: "univie", name: L("Musicology (BA)", "Musikwissenschaft (BA)", "Музыковедение (бакалавриат)", "Музикознавство (бакалаврат)"), degree: "BACHELOR", language: "DE", field: "arts_humanities", de: "C1", url: "https://studieren.univie.ac.at/en/degree-programmes/" },
  { key: "univie-ma-ds", uni: "univie", name: L("Data Science (MSc)", "Data Science (MSc)", "Data Science (магистратура)", "Data Science (магістратура)"), degree: "MASTER", language: "EN", field: "computer_science", en: "C1", url: "https://studieren.univie.ac.at/en/degree-programmes/" },
  { key: "univie-ma-cogsci", uni: "univie", name: L("Cognitive Science (MSc)", "Cognitive Science (MSc)", "Когнитивные науки (магистратура)", "Когнітивні науки (магістратура)"), degree: "MASTER", language: "EN", field: "psychology", en: "C1", url: "https://studieren.univie.ac.at/en/degree-programmes/" },
  { key: "univie-ma-econ", uni: "univie", name: L("Economics (MSc)", "Economics (MSc)", "Экономика (магистратура)", "Економіка (магістратура)"), degree: "MASTER", language: "EN", field: "economics", en: "C1", url: "https://studieren.univie.ac.at/en/degree-programmes/" },
  { key: "tuwien-ba-cs", uni: "tuwien", name: L("Computer Engineering (BSc)", "Technische Informatik (BSc)", "Компьютерная инженерия (бакалавриат)", "Комп'ютерна інженерія (бакалаврат)"), degree: "BACHELOR", language: "DE", field: "computer_science", de: "C1", url: "https://www.tuwien.at/en/studies/studies/" },
  { key: "tuwien-ba-arch", uni: "tuwien", name: L("Architecture (BSc)", "Architektur (BSc)", "Архитектура (бакалавриат)", "Архітектура (бакалаврат)"), degree: "BACHELOR", language: "DE", field: "architecture", de: "C1", url: "https://www.tuwien.at/en/studies/studies/" },
  { key: "tuwien-ma-ds", uni: "tuwien", name: L("Data Science (MSc)", "Data Science (MSc)", "Data Science (магистратура)", "Data Science (магістратура)"), degree: "MASTER", language: "EN", field: "computer_science", en: "B2", url: "https://www.tuwien.at/en/studies/studies/" },
  { key: "tuwien-ma-energy", uni: "tuwien", name: L("Energy Systems (MSc)", "Energiesysteme (MSc)", "Энергетические системы (магистратура)", "Енергетичні системи (магістратура)"), degree: "MASTER", language: "EN", field: "engineering", en: "B2", url: "https://www.tuwien.at/en/studies/studies/" },
  { key: "wu-ba-business", uni: "wu", name: L("Business, Economics and Social Sciences (BSc)", "Wirtschafts- und Sozialwissenschaften (BSc)", "Экономика и социальные науки (бакалавриат)", "Економіка та соціальні науки (бакалаврат)"), degree: "BACHELOR", language: "DE_EN", field: "business", de: "C1", en: "B2", url: "https://www.wu.ac.at/en/programs/" },
  { key: "wu-ma-finance", uni: "wu", name: L("Quantitative Finance (MSc)", "Quantitative Finance (MSc)", "Количественные финансы (магистратура)", "Кількісні фінанси (магістратура)"), degree: "MASTER", language: "EN", field: "business", en: "C1", url: "https://www.wu.ac.at/en/programs/" },
  { key: "meduni-ba-med", uni: "meduniwien", name: L("Human Medicine (Diploma)", "Humanmedizin (Diplom)", "Медицина (диплом)", "Медицина (диплом)"), degree: "BACHELOR", language: "DE", field: "medicine", de: "C1", url: "https://www.meduniwien.ac.at/web/en/studierende/" },
  { key: "unigraz-ba-bio", uni: "unigraz", name: L("Biology (BSc)", "Biologie (BSc)", "Биология (бакалавриат)", "Біологія (бакалаврат)"), degree: "BACHELOR", language: "DE", field: "natural_sciences", de: "C1", url: "https://www.uni-graz.at/en/studying/" },
  { key: "unigraz-ma-global", uni: "unigraz", name: L("Global Studies (MA)", "Global Studies (MA)", "Глобальные исследования (магистратура)", "Глобальні студії (магістратура)"), degree: "MASTER", language: "EN", field: "social_sciences", en: "B2", url: "https://www.uni-graz.at/en/studying/" },
  { key: "uibk-ba-tourism", uni: "uibk", name: L("Management and Economics (BSc)", "Wirtschaftswissenschaften (BSc)", "Менеджмент и экономика (бакалавриат)", "Менеджмент і економіка (бакалаврат)"), degree: "BACHELOR", language: "DE", field: "business", de: "C1", url: "https://www.uibk.ac.at/en/studies/" },
  { key: "uibk-ma-physics", uni: "uibk", name: L("Physics (MSc)", "Physik (MSc)", "Физика (магистратура)", "Фізика (магістратура)"), degree: "MASTER", language: "DE_EN", field: "natural_sciences", de: "B2", en: "B2", url: "https://www.uibk.ac.at/en/studies/" },
  { key: "jku-ba-ai", uni: "jku", name: L("Artificial Intelligence (BSc)", "Artificial Intelligence (BSc)", "Искусственный интеллект (бакалавриат)", "Штучний інтелект (бакалаврат)"), degree: "BACHELOR", language: "EN", field: "computer_science", en: "B2", url: "https://www.jku.at/en/studying/" },
  { key: "jku-ma-ai", uni: "jku", name: L("Artificial Intelligence (MSc)", "Artificial Intelligence (MSc)", "Искусственный интеллект (магистратура)", "Штучний інтелект (магістратура)"), degree: "MASTER", language: "EN", field: "computer_science", en: "B2", url: "https://www.jku.at/en/studying/" },
  { key: "plus-ba-comm", uni: "plus", name: L("Communication Studies (BA)", "Kommunikationswissenschaft (BA)", "Коммуникативистика (бакалавриат)", "Комунікативістика (бакалаврат)"), degree: "BACHELOR", language: "DE", field: "social_sciences", de: "C1", url: "https://www.plus.ac.at/en/studies/" },
  { key: "technikum-ba-it", uni: "technikum", name: L("Business Informatics (BSc)", "Wirtschaftsinformatik (BSc)", "Бизнес-информатика (бакалавриат)", "Бізнес-інформатика (бакалаврат)"), degree: "BACHELOR", language: "DE", field: "computer_science", de: "B2", url: "https://www.technikum-wien.at/en/" },
  { key: "technikum-ma-ai", uni: "technikum", name: L("AI Engineering (MSc)", "AI Engineering (MSc)", "Инженерия ИИ (магистратура)", "Інженерія ШІ (магістратура)"), degree: "MASTER", language: "EN", field: "computer_science", en: "B2", url: "https://www.technikum-wien.at/en/" },
];

export function programWindows(uniKey: string) {
  return uniKey === "univie" ? UNIVIE_WINDOWS : GENERIC_WINDOWS;
}

export const erasmusPartners = [
  { host: "Universidad Complutense de Madrid", country: "ES", places: 4, lang: "Spanish B1 or English B2", url: "https://www.ucm.es/english", deadline: "2027-04-15" },
  { host: "Alma Mater Studiorum – Università di Bologna", country: "IT", places: 3, lang: "Italian B1 or English B2", url: "https://www.unibo.it/en", deadline: "2027-05-15" },
  { host: "Sorbonne Université", country: "FR", places: 2, lang: "French B2", url: "https://www.sorbonne-universite.fr/en", deadline: "2027-04-30" },
  { host: "University of Helsinki", country: "FI", places: 3, lang: "English B2", url: "https://www.helsinki.fi/en", deadline: "2027-04-01" },
  { host: "Uniwersytet Jagielloński", country: "PL", places: 4, lang: "English B2", url: "https://en.uj.edu.pl", deadline: "2027-05-31" },
  { host: "KU Leuven", country: "BE", places: 2, lang: "English B2", url: "https://www.kuleuven.be/english", deadline: "2027-04-15" },
  { host: "Lund University", country: "SE", places: 2, lang: "English B2", url: "https://www.lunduniversity.lu.se", deadline: "2027-04-15" },
  { host: "Univerzita Karlova", country: "CZ", places: 5, lang: "English B2 or Czech B1", url: "https://cuni.cz/UKEN-1.html", deadline: "2027-05-15" },
];

export const packages = [
  { track: "A", tier: "STARTER", priceCents: 49000, name: L("Starter", "Starter", "Старт", "Старт"), features: ["checklist", "documents", "doc_check", "chat"] },
  { track: "A", tier: "GUIDED", priceCents: 129000, name: L("Guided", "Begleitet", "С сопровождением", "Із супроводом"), features: ["checklist", "documents", "doc_check", "chat", "form_prefill", "program_ranking", "call_30"] },
  { track: "A", tier: "FULL", priceCents: 249000, name: L("Full", "Komplett", "Полный", "Повний"), features: ["checklist", "documents", "doc_check", "chat", "form_prefill", "program_ranking", "call_30", "letter_review", "permit_support", "arrival_support"] },
  { track: "B", tier: "STARTER", priceCents: 19000, name: L("Starter", "Starter", "Старт", "Старт"), features: ["checklist", "documents", "doc_check", "chat"] },
  { track: "B", tier: "GUIDED", priceCents: 39000, name: L("Guided", "Begleitet", "С сопровождением", "Із супроводом"), features: ["checklist", "documents", "doc_check", "chat", "form_prefill", "program_ranking"] },
  { track: "B", tier: "FULL", priceCents: 69000, name: L("Full", "Komplett", "Полный", "Повний"), features: ["checklist", "documents", "doc_check", "chat", "form_prefill", "program_ranking", "letter_review", "learning_agreement_review"] },
] as const;

export const configValues = [
  { key: "funds.monthly.age24plus", value: 1308.39, note: "2026, OeAD/university pages", sourceUrl: "https://oead.at/en/to-austria/entry-and-residence", verify: false },
  { key: "funds.monthly.under24", value: 722.58, note: "VERIFY: sources differ (703.58 vs 722.58)", sourceUrl: "https://oead.at/en/to-austria/entry-and-residence", verify: true },
  { key: "funds.rentThreshold", value: 386.43, note: "Rent above this adds to required funds (OeAD example)", sourceUrl: "https://oead.at/en/to-austria/entry-and-residence", verify: false },
  { key: "insurance.oegk.monthly", value: 78.84, note: "2026", sourceUrl: "https://www.gesundheitskasse.at", verify: false },
  { key: "permit.fee", value: 218, note: "Approximate, 2026", sourceUrl: "https://www.migration.gv.at", verify: true },
  { key: "tuition.nonEu.semester", value: 726.72, note: "Plus ÖH fee", sourceUrl: "https://studieren.univie.ac.at/en/tuition-fee/", verify: false },
  { key: "oeh.fee.semester", value: 25.2, note: "ÖH fee per semester, VERIFY", sourceUrl: "https://www.oeh.ac.at", verify: true },
  { key: "UA_TUITION_WAIVER_ACTIVE", value: true, note: "VERIFY each semester", sourceUrl: "https://studieren.univie.ac.at/en/tuition-fee/", verify: true },
  { key: "chat.slaHours", value: 24, note: "Working hours", sourceUrl: null, verify: false },
  { key: "deadline.defaultBufferDays", value: 14, note: "", sourceUrl: null, verify: false },
  { key: "erasmus.grant.monthly", value: { min: 470, max: 520 }, note: "€470–520/month by country + travel support", sourceUrl: "https://international.univie.ac.at/en/", verify: true },
  { key: "ai.autonomousConfidenceThreshold", value: 0.75, note: "Minimum confidence for AI_AUTONOMOUS replies", sourceUrl: null, verify: false },
  { key: "documents.retentionMonths", value: 12, note: "Delete documents this many months after a case is CLOSED", sourceUrl: null, verify: false },
] as const;

export const CHECKED_AT = CHECKED;
