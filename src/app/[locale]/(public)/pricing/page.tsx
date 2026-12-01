import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Check, Minus } from "lucide-react";
import type { Track } from "@prisma/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { ThirdPartyCosts } from "@/components/billing/third-party-costs";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { cn, formatEur, tr } from "@/lib/utils";
import { splitPrice, thirdPartyCosts } from "@/server/payments/service";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "pricing" });
  return { title: t("metaTitle"), description: t("metaDescription") };
}

const FAQ = ["guarantee", "parts", "thirdParty", "upgrade", "refund", "russia"] as const;

/** P5: packages from the Package table, per track. */
export default async function PricingPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ track?: string }> }) {
  const { locale } = await params;
  const sp = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations("pricing");
  const tf = await getTranslations("packages.features");
  const track: Track = sp.track === "B" ? "B" : "A";
  const packages = await db.package.findMany({ where: { track, active: true }, orderBy: { priceCents: "asc" } });
  const allFeatures = [...new Set(packages.flatMap((p) => p.features as string[]))];
  const costs = await thirdPartyCosts(track);
  const popular = packages.find((p) => p.tier === "GUIDED")?.id;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-12 px-4 py-12">
      <header className="flex flex-col gap-3">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t("title")}</h1>
        <p className="max-w-2xl text-muted-foreground">{t("subtitle")}</p>
        <nav aria-label={t("trackTabs")} className="mt-2 inline-flex w-fit rounded-md bg-muted p-1" data-testid="pricing-tracks">
          {(["A", "B"] as const).map((k) => (
            <Link
              key={k}
              href={`/pricing?track=${k}`}
              aria-current={track === k ? "page" : undefined}
              className={cn("rounded-sm px-3 py-1.5 text-sm font-medium", track === k ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground")}
            >
              {t(`tracks.${k}`)}
            </Link>
          ))}
        </nav>
      </header>

      <section aria-labelledby="tiers" className="grid grid-cols-1 gap-4 md:grid-cols-3" data-testid="pricing-tiers">
        <h2 id="tiers" className="sr-only">{t("tiersTitle")}</h2>
        {packages.map((p) => {
          const { part1, part2 } = splitPrice(p.priceCents, p.part1Percent);
          return (
            <Card key={p.id} className={cn("flex flex-col", p.id === popular && "border-primary shadow-md")} data-testid="pricing-tier" data-tier={p.tier}>
              <CardHeader>
                <CardTitle className="flex items-center justify-between gap-2">
                  {tr(p.name, locale)}
                  {p.id === popular && <Badge>{t("popular")}</Badge>}
                </CardTitle>
                <p className="text-3xl font-semibold">{formatEur(p.priceCents, locale)}</p>
                <p className="text-xs text-muted-foreground">{t("split", { part1: formatEur(part1, locale), part2: formatEur(part2, locale) })}</p>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col gap-4">
                <p className="text-sm text-muted-foreground">{t(`tierHints.${p.tier}`)}</p>
                <ul className="flex flex-1 flex-col gap-1.5 text-sm">
                  {(p.features as string[]).map((f) => (
                    <li key={f} className="flex items-start gap-2"><Check className="mt-0.5 size-4 shrink-0 text-status-green" aria-hidden />{tf(f)}</li>
                  ))}
                </ul>
                <Button asChild variant={p.id === popular ? "default" : "outline"}>
                  <Link href={`/sign-up?track=${track}&package=${track}-${p.tier}`} data-testid="pricing-cta">{t("cta")}</Link>
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </section>

      <section aria-labelledby="compare" className="flex flex-col gap-4">
        <h2 id="compare" className="text-xl font-semibold">{t("compareTitle")}</h2>
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-sm" data-testid="pricing-compare">
            <thead>
              <tr className="border-b bg-muted/50 text-left">
                <th className="p-3 font-medium">{t("feature")}</th>
                {packages.map((p) => <th key={p.id} className="p-3 text-center font-medium">{tr(p.name, locale)}</th>)}
              </tr>
            </thead>
            <tbody>
              {allFeatures.map((f) => (
                <tr key={f} className="border-b last:border-0">
                  <td className="p-3">{tf(f)}</td>
                  {packages.map((p) => (
                    <td key={p.id} className="p-3 text-center">
                      {(p.features as string[]).includes(f) ? <Check className="mx-auto size-4 text-status-green" aria-label={t("included")} /> : <Minus className="mx-auto size-4 text-muted-foreground" aria-label={t("notIncluded")} />}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="how" className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <h2 id="how" className="text-xl font-semibold">{t("howTitle")}</h2>
          <p className="text-sm text-muted-foreground">{t(`how.${track}`)}</p>
        </div>
        <div className="flex flex-col gap-2">
          <h2 className="text-xl font-semibold">{t("thirdPartyTitle")}</h2>
          <ThirdPartyCosts costs={costs} />
        </div>
      </section>

      <section aria-labelledby="faq" className="flex max-w-3xl flex-col gap-2">
        <h2 id="faq" className="text-xl font-semibold">{t("faqTitle")}</h2>
        <Accordion type="single" collapsible data-testid="pricing-faq">
          {FAQ.map((q) => (
            <AccordionItem key={q} value={q}>
              <AccordionTrigger>{t(`faq.${q}.q`)}</AccordionTrigger>
              <AccordionContent><p className="pb-4 text-sm text-muted-foreground">{t(`faq.${q}.a`)}</p></AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>

      <p className="text-sm font-medium">{t("noGuarantee")}</p>
    </div>
  );
}
