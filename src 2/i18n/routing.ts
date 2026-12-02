import { defineRouting } from "next-intl/routing";

export const locales = ["ru", "uk", "en", "de"] as const;
export type AppLocale = (typeof locales)[number];

export const routing = defineRouting({
  locales,
  defaultLocale: "en",
  localePrefix: "always",
  localeDetection: true,
});
