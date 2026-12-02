import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { CheckCircle2, Clock } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RefreshUntilPaid } from "@/components/billing/refresh-until-paid";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Return page after checkout. With Stripe the webhook may arrive a moment later, so it refreshes until paid. */
export default async function PaymentSuccessPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ session?: string }> }) {
  const { locale } = await params;
  const { session } = await searchParams;
  setRequestLocale(locale);
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in`);
  const t = await getTranslations("billing");
  const p = session
    ? await db.payment.findFirst({ where: { providerSessionId: session, order: { case: { studentId: user.id } } }, include: { invoice: { select: { id: true, number: true } } } })
    : null;
  const paid = p?.status === "PAID";
  return (
    <Card className="mx-auto mt-8 max-w-lg" data-testid="payment-result" data-paid={paid}>
      <CardContent className="flex flex-col items-center gap-4 p-8 text-center sm:p-8">
        {paid ? <CheckCircle2 className="size-10 text-status-green" aria-hidden /> : <Clock className="size-10 text-status-amber" aria-hidden />}
        <h1 className="text-xl font-semibold">{paid ? t("success.title") : t("success.pending")}</h1>
        <p className="text-sm text-muted-foreground">{paid ? t("success.body") : t("success.pendingBody")}</p>
        {!paid && p && <RefreshUntilPaid />}
        <div className="flex flex-wrap justify-center gap-2">
          {paid && p?.invoice && (
            <Button asChild variant="outline">
              <a href={`/api/invoices/${p.invoice.id}`} download data-testid="success-invoice">{t("downloadInvoice", { number: p.invoice.number })}</a>
            </Button>
          )}
          <Button asChild><Link href="/app/billing">{t("success.back")}</Link></Button>
        </div>
      </CardContent>
    </Card>
  );
}
