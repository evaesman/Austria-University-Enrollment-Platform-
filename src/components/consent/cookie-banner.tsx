"use client";
import { useEffect, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Link, usePathname } from "@/i18n/navigation";
import { consentStatusAction, setConsentAction, trackPageViewAction } from "@/server/consent/actions";

const OPEN_EVENT = "open-cookie-settings";
const readChoice = () => document.cookie.split("; ").find((c) => c.startsWith("consent="))?.split("=")[1] ?? null;

/** Consent banner + page_view tracker. Nothing is tracked until the visitor opts in. */
export function CookieBanner() {
  const t = useTranslations("cookies");
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    const c = readChoice();
    setChoice(c);
    if (!c) consentStatusAction().then((s) => setOpen(s.ask)).catch(() => {});
    const reopen = () => setOpen(true);
    window.addEventListener(OPEN_EVENT, reopen);
    return () => window.removeEventListener(OPEN_EVENT, reopen);
  }, []);

  useEffect(() => {
    if (choice === "analytics") trackPageViewAction(pathname).catch(() => {});
  }, [pathname, choice]);

  const decide = (c: "essential" | "analytics") =>
    start(async () => {
      await setConsentAction(c);
      setChoice(c);
      setOpen(false);
    });

  if (!open) return null;
  return (
    <section
      role="region"
      aria-label={t("title")}
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-card p-4 shadow-lg sm:inset-x-auto sm:right-4 sm:bottom-4 sm:max-w-md sm:rounded-lg sm:border"
      data-testid="cookie-banner"
    >
      <p className="font-medium">{t("title")}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        {t("body")}{" "}
        <Link href="/privacy#cookies" className="text-primary underline-offset-4 hover:underline">{t("more")}</Link>
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => decide("essential")} disabled={pending} data-testid="cookie-essential">{t("essential")}</Button>
        <Button size="sm" variant="outline" onClick={() => decide("analytics")} disabled={pending} data-testid="cookie-accept">{t("accept")}</Button>
      </div>
    </section>
  );
}

export function CookieSettingsLink({ label }: { label: string }) {
  return (
    <button type="button" className="text-left hover:underline" onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))} data-testid="cookie-settings">
      {label}
    </button>
  );
}
