import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export type LocalizedText = Partial<Record<"ru" | "uk" | "en" | "de", string>>;

/** Pick a localized string, falling back to English, then any value. */
export function tr(value: unknown, locale: string): string {
  if (value == null) return "";
  if (typeof value === "string") return value;
  const v = value as LocalizedText;
  return (
    v[locale as keyof LocalizedText] ?? v.en ?? v.ru ?? Object.values(v).find((x) => typeof x === "string") ?? ""
  );
}

export function formatEur(cents: number, locale = "en") {
  return new Intl.NumberFormat(intlLocale(locale), { style: "currency", currency: "EUR" }).format(cents / 100);
}

export function intlLocale(locale: string) {
  return { ru: "ru-RU", uk: "uk-UA", en: "en-GB", de: "de-AT" }[locale] ?? "en-GB";
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}
