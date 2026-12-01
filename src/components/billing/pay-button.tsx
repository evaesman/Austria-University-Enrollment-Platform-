"use client";
import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { CreditCard, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { payAction, upgradeAction } from "@/server/payments/actions";

/** Starts checkout and leaves for the provider (Stripe Checkout or the mock success route). */
export function PayButton({ paymentId, label, variant = "default" }: { paymentId: string; label: string; variant?: "default" | "outline" }) {
  return <CheckoutButton run={(locale) => payAction({ paymentId, locale })} label={label} variant={variant} testId="pay-button" />;
}

export function UpgradeButton({ packageId, label }: { packageId: string; label: string }) {
  return <CheckoutButton run={(locale) => upgradeAction({ packageId, locale })} label={label} variant="outline" testId="upgrade-button" />;
}

function CheckoutButton({
  run,
  label,
  variant,
  testId,
}: {
  run: (locale: string) => Promise<{ ok: true; url: string } | { ok: false; error: string }>;
  label: string;
  variant: "default" | "outline";
  testId: string;
}) {
  const t = useTranslations("billing");
  const locale = useLocale();
  const [busy, setBusy] = React.useState(false);
  return (
    <Button
      variant={variant}
      disabled={busy}
      data-testid={testId}
      onClick={async () => {
        setBusy(true);
        const r = await run(locale);
        if (!r.ok) {
          setBusy(false);
          return void toast.error(t.has(`errors.${r.error}`) ? t(`errors.${r.error}`) : t("errors.failed"));
        }
        window.location.assign(r.url);
      }}
    >
      {busy ? <Loader2 className="animate-spin" /> : <CreditCard />}
      {label}
    </Button>
  );
}
