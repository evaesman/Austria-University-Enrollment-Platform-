import type { HandlerMode, ReferralTarget } from "@prisma/client";

/**
 * Chat guardrails (section 7.4). Pure functions, unit tested. They run on top of the system prompt:
 * a sensitive question never reaches the model in autonomous mode, and a reply with an amount or a
 * date that is not in the context is never sent.
 */

/** Global flag `chat.ai_autoreply` overrides the per-case mode (D-027). */
export function resolveMode(caseMode: HandlerMode, autoreplyFlag: boolean): HandlerMode {
  return autoreplyFlag ? "AI_AUTONOMOUS" : caseMode;
}

export type SensitiveTopic = "refusalAppeal" | "legalStatus" | "criminalRecord" | "sanctions" | "banking";

const TOPICS: Record<SensitiveTopic, RegExp[]> = {
  refusalAppeal: [
    /\brefus/i, /\bden(y|ied|ial)\b/i, /\breject/i, /\bappeal/i,
    /отказ/i, /отклон/i, /апелляц/i, /обжал/i,
    /відмов/i, /апеляц/i, /оскарж/i,
    /ablehn/i, /abgelehnt/i, /berufung/i, /einspruch/i, /beschwerde/i, /rechtsmittel/i,
  ],
  legalStatus: [
    /\basylum\b/i, /change (my|of) (legal |residence )?status/i, /deport/i, /overstay/i,
    /убежищ/i, /депорт/i, /смен\S* статус/i, /притулок/i, /змін\S* статус/i,
    /\basyl/i, /abschieb/i, /aufenthaltsstatus ändern/i,
  ],
  criminalRecord: [/criminal record/i, /\bconvict/i, /судимост/i, /судимість/i, /strafregister/i, /vorstraf/i],
  sanctions: [/sanction/i, /санкци/i, /санкці/i, /sanktion/i],
  banking: [
    /bank account/i, /\bswift\b/i, /blocked (payment|transfer|card)/i, /money transfer/i,
    /банковск\S* сч[её]т/i, /перевод\S* (денег|средств)/i, /заблокир/i, /банківськ\S* рахун/i, /переказ/i,
    /bankkonto/i, /überweisung/i, /konto (gesperrt|eröffnen)/i,
  ],
};

export function detectSensitiveTopic(text: string): SensitiveTopic | null {
  for (const [topic, list] of Object.entries(TOPICS) as [SensitiveTopic, RegExp[]][]) {
    if (list.some((r) => r.test(text))) return topic;
  }
  return null;
}

/** Official places to send the student to, per topic. */
export const REFERRAL_LINKS: Record<ReferralTarget, string> = {
  OEH: "https://www.oeh.ac.at",
  OEAD: "https://oead.at/en/",
  IMMIGRATION_AUTHORITY: "https://www.migration.gv.at/en/",
  UNIVERSITY_ADMISSIONS: "https://studienwahl.at/en/",
  OTHER: "https://www.oesterreich.gv.at/en/",
};

export function referralsFor(topic: SensitiveTopic | null): ReferralTarget[] {
  switch (topic) {
    case "refusalAppeal":
    case "legalStatus":
      return ["OEH", "OEAD", "IMMIGRATION_AUTHORITY"];
    case "criminalRecord":
      return ["OEH", "IMMIGRATION_AUTHORITY"];
    case "sanctions":
    case "banking":
      return ["OEH", "OEAD"];
    default:
      return ["OEH", "OEAD"];
  }
}

// ───────────────────────────── Post-check ─────────────────────────────

const MONTHS: Record<string, number> = {};
const monthNames: string[][] = [
  ["january", "jan", "januar", "jänner", "января", "январь", "січня", "січень"],
  ["february", "feb", "februar", "февраля", "февраль", "лютого", "лютий"],
  ["march", "mar", "märz", "марта", "март", "березня", "березень"],
  ["april", "apr", "апреля", "апрель", "квітня", "квітень"],
  ["may", "mai", "мая", "май", "травня", "травень"],
  ["june", "jun", "juni", "июня", "июнь", "червня", "червень"],
  ["july", "jul", "juli", "июля", "июль", "липня", "липень"],
  ["august", "aug", "августа", "август", "серпня", "серпень"],
  ["september", "sep", "sept", "сентября", "сентябрь", "вересня", "вересень"],
  ["october", "oct", "oktober", "okt", "октября", "октябрь", "жовтня", "жовтень"],
  ["november", "nov", "ноября", "ноябрь", "листопада", "листопад"],
  ["december", "dec", "dezember", "dez", "декабря", "декабрь", "грудня", "грудень"],
];
monthNames.forEach((names, i) => names.forEach((n) => (MONTHS[n] = i + 1)));
const MONTH_RE = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join("|");

const pad = (n: number) => String(n).padStart(2, "0");

/** All dates in a text, normalised to YYYY-MM-DD. */
export function extractDates(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) out.add(`${m[1]}-${m[2]}-${m[3]}`);
  for (const m of text.matchAll(/\b(\d{1,2})[./](\d{1,2})[./](\d{4})\b/g)) out.add(`${m[3]}-${pad(+m[2])}-${pad(+m[1])}`);
  const dayFirst = new RegExp(`(\\d{1,2})\\.?\\s+(${MONTH_RE})\\.?,?\\s+(\\d{4})`, "giu");
  for (const m of text.matchAll(dayFirst)) out.add(`${m[3]}-${pad(MONTHS[m[2].toLowerCase()])}-${pad(+m[1])}`);
  const monthFirst = new RegExp(`(?<![\\p{L}])(${MONTH_RE})\\.?\\s+(\\d{1,2}),?\\s+(\\d{4})`, "giu");
  for (const m of text.matchAll(monthFirst)) out.add(`${m[3]}-${pad(MONTHS[m[1].toLowerCase()])}-${pad(+m[2])}`);
  return [...out];
}

function parseAmount(raw: string): number | null {
  let s = raw.replace(/[\s ']/g, "");
  // "1.234,56" or "1,234.56" or "726,72" or "1234"
  if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(/[.,](?=\d{3}(\D|$))/g, "").replace(/,/g, "");
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

/** All money amounts (EUR and other common currencies) in a text. */
export function extractAmounts(text: string): number[] {
  const CUR = "(?:€|eur|euro|евро|євро|usd|\\$|rub|₽|руб\\.?|uah|₴|грн\\.?)";
  const NUM = "(\\d{1,3}(?:[\\s\\u00a0.,']\\d{3})*(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)";
  const out = new Set<number>();
  for (const m of text.matchAll(new RegExp(`${CUR}\\s?${NUM}`, "giu"))) {
    const n = parseAmount(m[1]);
    if (n !== null) out.add(n);
  }
  for (const m of text.matchAll(new RegExp(`${NUM}\\s?${CUR}(?![\\p{L}])`, "giu"))) {
    const n = parseAmount(m[1]);
    if (n !== null) out.add(n);
  }
  return [...out];
}

export type PostCheckResult = { ok: true } | { ok: false; unknownDates: string[]; unknownAmounts: number[] };

/** Block a reply that mentions an amount or a date that is not in the context it was given. */
export function postCheck(reply: string, contextText: string): PostCheckResult {
  const ctxDates = new Set(extractDates(contextText));
  const ctxAmounts = new Set(extractAmounts(contextText));
  // Plain numbers in the context also count as known amounts (config values are stored without a currency sign).
  for (const m of contextText.matchAll(/\b\d+(?:[.,]\d{1,2})?\b/g)) {
    const n = parseAmount(m[0]);
    if (n !== null) ctxAmounts.add(n);
  }
  const unknownDates = extractDates(reply).filter((d) => !ctxDates.has(d));
  const unknownAmounts = extractAmounts(reply).filter((a) => !ctxAmounts.has(a));
  return unknownDates.length || unknownAmounts.length ? { ok: false, unknownDates, unknownAmounts } : { ok: true };
}
