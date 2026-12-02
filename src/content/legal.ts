import { COMPANY } from "@/lib/company";
import { DELETION_GRACE_DAYS } from "@/server/account/data";
import { en } from "./legal-en";
import { de } from "./legal-de";
import { ru } from "./legal-ru";
import { uk } from "./legal-uk";

/**
 * Legal pages (imprint, privacy, terms). DRAFTS: every page shows "have it checked before launch"
 * (pre-launch checklist in README). Kept out of the i18n bundles because they are long and only
 * needed on these pages. `{name}`-style placeholders are filled from COMPANY.
 */
export type LegalSection = { id?: string; h: string; p: string[] };
export type LegalDoc = { title: string; intro: string; sections: LegalSection[] };
export type LegalSet = Record<"imprint" | "privacy" | "terms", LegalDoc>;
export type LegalPage = keyof LegalSet;

const SETS: Record<string, LegalSet> = { en, de, ru, uk };

export function legalDoc(page: LegalPage, locale: string): LegalDoc {
  const doc = (SETS[locale] ?? en)[page];
  const vars: Record<string, string> = { ...COMPANY, graceDays: String(DELETION_GRACE_DAYS) } as unknown as Record<string, string>;
  const fill = (s: string) => s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
  return { title: doc.title, intro: fill(doc.intro), sections: doc.sections.map((s) => ({ ...s, h: fill(s.h), p: s.p.map(fill) })) };
}
