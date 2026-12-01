import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { Check, Download, Info } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader, EmptyState } from "@/components/app/states";
import { StatusChip } from "@/components/app/status-chip";
import { PayButton, UpgradeButton } from "@/components/billing/pay-button";
import { ThirdPartyCosts } from "@/components/billing/third-party-costs";
import { getCurrentUser } from "@/lib/session";
import { formatEur, tr } from "@/lib/utils";
import { getStudentCase } from "@/server/cases/student-case";
import { getPaymentProvider } from "@/providers/payments";
import { ensureOrder, PART2_TRIGGER_STAGE, thirdPartyCosts, upgradeOptions, type ThirdPartyCost } from "@/server/payments/service";

export const dynamic = "force-dynamic";

export default async function BillingPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ cancelled?: string }> }) {
  const { locale } = await params;
  const sp = await searchParams;
  setRequestLocale(locale);
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in`);
  const t = await getTranslations("billing");
  const tn = await getTranslations("app.nav");
  const tf = await getTranslations("packages.features");
  const ts = await getTranslations("stages");
  const format = await getFormatter();
  const c = await getStudentCase(user.id);
  if (!c) return <EmptyState title={tn("billing")} body={t("noCase")} />;
  const order = await ensureOrder(c.id);
  if (!order) return <EmptyState title={tn("billing")} body={t("noPackage")} />;
  const upgrades = await upgradeOptions(c.id);
  const costs = ((order.thirdPartyCosts as unknown as ThirdPartyCost[] | null) ?? (await thirdPartyCosts(c.track))) as ThirdPartyCost[];
  const features = order.package.features as string[];
  const mock = getPaymentProvider().name === "mock";
  const schedule = order.payments.filter((p) => p.kind !== "REFUND");
  const refunds = order.payments.filter((p) => p.kind === "REFUND");
  const invoices = order.payments.filter((p) => p.invoice).map((p) => ({ ...p.invoice!, kind: p.kind }));
  const eur = (cents: number) => formatEur(cents, locale);

  return (
    <>
      <PageHeader title={tn("billing")} description={t("intro")} />
      {sp.cancelled && <p className="mb-4 rounded-md bg-status-amber-bg p-3 text-sm text-status-amber" role="status">{t("cancelled")}</p>}
      {mock && <p className="mb-4 flex items-center gap-2 rounded-md border border-dashed p-3 text-sm text-muted-foreground" data-testid="mock-payments"><Info className="size-4 shrink-0" aria-hidden />{t("mockNote")}</p>}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card data-testid="package-card">
          <CardHeader>
            <CardTitle className="flex flex-wrap items-baseline justify-between gap-2">
              <span>{tr(order.package.name, locale)}</span>
              <span className="text-base font-normal text-muted-foreground">{eur(order.totalCents)}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <ul className="flex flex-col gap-1.5 text-sm">
              {features.map((f) => (
                <li key={f} className="flex items-start gap-2"><Check className="mt-0.5 size-4 shrink-0 text-status-green" aria-hidden />{tf(f)}</li>
              ))}
            </ul>
            {upgrades.length > 0 && (
              <div className="flex flex-col gap-2 border-t pt-4" data-testid="upgrades">
                <p className="text-sm font-medium">{t("upgradeTitle")}</p>
                {upgrades.map((u) => (
                  <div key={u.pkg.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span>{tr(u.pkg.name, locale)} · {t("upgradeDiff", { amount: eur(u.differenceCents) })}</span>
                    <UpgradeButton packageId={u.pkg.id} label={t("upgrade")} />
                  </div>
                ))}
                <p className="text-xs text-muted-foreground">{t("upgradeHint")}</p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card data-testid="payment-schedule">
          <CardHeader><CardTitle>{t("schedule")}</CardTitle></CardHeader>
          <CardContent>
            <ul className="divide-y">
              {schedule.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3" data-testid="payment-row" data-kind={p.kind} data-status={p.status}>
                  <div className="min-w-0">
                    <p className="font-medium">{t(`kinds.${p.kind}`)} · {eur(p.amountCents)}</p>
                    <p className="text-xs text-muted-foreground">
                      {p.status === "PAID" && p.paidAt
                        ? t("paidOn", { date: format.dateTime(p.paidAt, { dateStyle: "medium" }) })
                        : p.kind === "PART_2" && p.status === "SCHEDULED"
                          ? t("part2When", { stage: ts(PART2_TRIGGER_STAGE[c.track]) })
                          : p.dueAt
                            ? t("dueBy", { date: format.dateTime(p.dueAt, { dateStyle: "medium" }) })
                            : null}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusChip status={p.status} />
                    {["DUE", "PENDING", "FAILED"].includes(p.status) && <PayButton paymentId={p.id} label={t("payNow")} />}
                  </div>
                </li>
              ))}
              {refunds.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-3 text-sm" data-testid="refund-row">
                  <span>{t("kinds.REFUND")} · {eur(-p.amountCents)}</span>
                  <span className="text-xs text-muted-foreground">{p.paidAt && format.dateTime(p.paidAt, { dateStyle: "medium" })}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">{t("twoParts", { stage: ts(PART2_TRIGGER_STAGE[c.track]) })}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>{t("invoices")}</CardTitle></CardHeader>
          <CardContent>
            {invoices.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("noInvoices")}</p>
            ) : (
              <ul className="divide-y" data-testid="invoice-list">
                {invoices.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                    <span>
                      <span className="font-medium">{i.amountCents < 0 ? t("creditNote") : t("invoice")} {i.number}</span>
                      <span className="block text-xs text-muted-foreground">{format.dateTime(i.issuedAt, { dateStyle: "medium" })} · {eur(i.amountCents)}</span>
                    </span>
                    <a href={`/api/invoices/${i.id}`} download className="inline-flex items-center gap-1 rounded-md border px-3 py-1.5 hover:bg-muted" data-testid="invoice-download">
                      <Download className="size-4" aria-hidden />PDF
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>{t("thirdParty.title")}</CardTitle></CardHeader>
          <CardContent><ThirdPartyCosts costs={costs} /></CardContent>
        </Card>
      </div>
      <p className="mt-6 text-xs text-muted-foreground">{t("refundHint")}</p>
    </>
  );
}
