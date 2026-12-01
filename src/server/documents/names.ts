/**
 * Name comparison across documents. Pure functions, unit-tested.
 * Russian/Ukrainian names appear in several Latin spellings (ICAO 9303 since 2013, older GOST/German
 * styles), so we compare on a "loose" key and tell apart a real mismatch from a spelling variant.
 */

const CYR: Record<string, string> = {
  А: "A", Б: "B", В: "V", Г: "G", Ґ: "G", Д: "D", Е: "E", Ё: "E", Є: "IE", Ж: "ZH", З: "Z", И: "I", І: "I", Ї: "I", Й: "I",
  К: "K", Л: "L", М: "M", Н: "N", О: "O", П: "P", Р: "R", С: "S", Т: "T", У: "U", Ф: "F", Х: "KH", Ц: "TS", Ч: "CH",
  Ш: "SH", Щ: "SHCH", Ъ: "IE", Ы: "Y", Ь: "", Э: "E", Ю: "IU", Я: "IA",
};

/** Cyrillic → Latin (ICAO 9303), uppercase, diacritics removed. */
export function toLatin(name: string): string {
  return name
    .toUpperCase()
    .split("")
    .map((ch) => CYR[ch] ?? ch)
    .join("")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

/** Tokens of a name: uppercase Latin words; hyphenated surnames split into parts. */
export function nameTokens(name: string): string[] {
  return toLatin(name)
    .split(/[\s,\-–]+/)
    .map((t) => t.replace(/[^A-Z]/g, ""))
    .filter(Boolean);
}

/** Collapses common transliteration differences: Y/I/J, KH/H/G, IA/YA/JA, IU/YU/JU, W/V, doubled letters. */
export function looseToken(t: string): string {
  return t
    .replace(/SHCH|SCH/g, "S")
    .replace(/KH/g, "H") // Х = KH (ICAO) or H (older styles)
    .replace(/TSCH|TSH|TCH|TZ|TS|CH|SH|ZH/g, (m) => m[0])
    .replace(/G/g, "H") // Ukrainian Г = H in UA passports, G in RU
    .replace(/[YJ]/g, "I")
    .replace(/W/g, "V")
    .replace(/IE/g, "E")
    .replace(/(.)\1+/g, "$1");
}

export type NameComparison = "SAME" | "VARIANT" | "DIFFERENT";

/** Order-independent comparison of two full names. Patronymics (present on one side only) are ignored. */
export function compareNames(a: string, b: string): NameComparison {
  const ta = nameTokens(a);
  const tb = nameTokens(b);
  if (!ta.length || !tb.length) return "SAME";
  const [short, long] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  const exact = (x: string[], y: string[]) => x.every((t) => y.includes(t));
  if (exact(short, long) && (short.length === long.length || isPatronymicExtra(short, long, (x, y) => x === y))) return "SAME";
  const ls = short.map(looseToken);
  const ll = long.map(looseToken);
  if (ls.every((t) => ll.includes(t)) && (ls.length === ll.length || isPatronymicExtra(short, long, (x, y) => looseToken(x) === looseToken(y)))) {
    return "VARIANT";
  }
  return "DIFFERENT";
}

/** True when the longer name only adds a patronymic (…OVICH/…EVICH/…OVNA/…EVNA/…ICH/…INICHNA). */
function isPatronymicExtra(short: string[], long: string[], eq: (x: string, y: string) => boolean): boolean {
  const extra = long.filter((t) => !short.some((s) => eq(s, t)));
  return extra.length > 0 && extra.every((t) => /(OVICH|EVICH|ICH|OVNA|EVNA|IVNA|INICHNA|ICHNA)$/.test(t));
}
