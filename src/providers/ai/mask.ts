/**
 * Passport and ID numbers must never reach the AI (spec 13). Mask anything that looks like one
 * in text we send, and in text we get back (in case the model echoes one from an image).
 * Patterns: RU internal (4+6 digits), RU/UA foreign passport (2 digits + 7, or 2 letters + 6), generic long alphanumerics.
 */
const PATTERNS = [
  /\b\d{2}\s?\d{2}\s?\d{6}\b/g, // RU internal passport "45 06 123456"
  /\b\d{2}\s?\d{7}\b/g, // RU zagranpassport "75 1234567"
  /\b[A-Z]{2}\s?\d{6,7}\b/g, // UA "FA123456", EU style
  /\b(?=[A-Z0-9]*\d{5})[A-Z0-9]{8,12}\b/g, // MRZ-ish number blocks
];

export function maskIdNumbers(text: string): string {
  let out = text;
  for (const p of PATTERNS) out = out.replace(p, "[MASKED]");
  return out;
}

/** Deep-mask every string in a JSON-like value. */
export function maskDeep<T>(value: T): T {
  if (typeof value === "string") return maskIdNumbers(value) as T;
  if (Array.isArray(value)) return value.map(maskDeep) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, maskDeep(v)])) as T;
  }
  return value;
}
