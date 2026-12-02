import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { CookieSettingsLink } from "@/components/consent/cookie-banner";

export async function PublicFooter() {
  const t = await getTranslations("nav");
  const tc = await getTranslations("compliance");
  const common = await getTranslations("common");
  return (
    <footer className="mt-16 border-t bg-card">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-3">
        <div className="flex flex-col gap-2">
          <p className="font-semibold">{common("appName")}</p>
          <p className="text-sm text-muted-foreground">{tc("guidanceNote")}</p>
        </div>
        <nav aria-label="Footer" className="flex flex-col gap-2 text-sm">
          <Link href="/programs" className="hover:underline">{t("programs")}</Link>
          <Link href="/quiz" className="hover:underline">{t("quiz")}</Link>
          <Link href="/free-checklist" className="hover:underline">{t("freeChecklist")}</Link>
          <Link href="/pricing" className="hover:underline">{t("pricing")}</Link>
          <Link href="/guides" className="hover:underline">{t("guides")}</Link>
          <Link href="/stories" className="hover:underline">{t("stories")}</Link>
          <Link href="/book" className="hover:underline">{t("book")}</Link>
        </nav>
        <nav aria-label="Legal" className="flex flex-col gap-2 text-sm">
          <Link href="/imprint" className="hover:underline">{t("imprint")}</Link>
          <Link href="/privacy" className="hover:underline">{t("privacy")}</Link>
          <Link href="/terms" className="hover:underline">{t("terms")}</Link>
          <CookieSettingsLink label={t("cookieSettings")} />
        </nav>
      </div>
    </footer>
  );
}
