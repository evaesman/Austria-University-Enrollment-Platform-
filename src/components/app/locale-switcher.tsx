"use client";
import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { useSearchParams } from "next/navigation";
import { Globe } from "lucide-react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { routing, type AppLocale } from "@/i18n/routing";
import { saveLocalePreference } from "@/server/account/locale-action";

const LABELS: Record<AppLocale, string> = { ru: "Русский", uk: "Українська", en: "English", de: "Deutsch" };

export function LocaleSwitcher({ persist = false }: { persist?: boolean }) {
  const locale = useLocale();
  const t = useTranslations("common");
  const pathname = usePathname();
  const router = useRouter();
  const search = useSearchParams();
  const [pending, start] = useTransition();
  return (
    <label className="relative inline-flex items-center gap-1 text-sm">
      <Globe className="size-4 text-muted-foreground" aria-hidden />
      <span className="sr-only">{t("language")}</span>
      <select
        data-testid="locale-switcher"
        className="h-9 rounded-md border border-transparent bg-transparent pr-1 text-sm hover:border-input focus-visible:outline-2 focus-visible:outline-ring"
        value={locale}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.value as AppLocale;
          start(async () => {
            if (persist) await saveLocalePreference(next);
            const qs = search.toString();
            router.replace(qs ? `${pathname}?${qs}` : pathname, { locale: next });
            router.refresh();
          });
        }}
      >
        {routing.locales.map((l) => (
          <option key={l} value={l}>
            {LABELS[l]}
          </option>
        ))}
      </select>
    </label>
  );
}
