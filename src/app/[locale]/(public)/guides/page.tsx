import type { Metadata } from "next";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { Search } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Link } from "@/i18n/navigation";
import { guideFilterSchema, listGuides } from "@/server/content/guides";

export const dynamic = "force-dynamic";
const FAQ = ["legal", "guarantee", "russianPayments", "timeline", "language", "erasmus"] as const;
const selectCls = "h-10 w-full rounded-md border bg-background px-3 text-sm";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "guides" });
  return { title: t("title"), description: t("intro") };
}

/** P7 guides & FAQ: filter by track and citizenship, search. */
export default async function GuidesPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const f = guideFilterSchema.parse(await searchParams);
  const t = await getTranslations("guides");
  const format = await getFormatter();
  const guides = await listGuides(locale, f);

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-8 px-4 py-10">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-muted-foreground">{t("intro")}</p>
      </header>

      <form method="get" className="grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-4" aria-label={t("filters")} data-testid="guide-filters">
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor="q">{t("search")}</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input id="q" name="q" defaultValue={f.q} className="pl-9" data-testid="guide-search" />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="track">{t("track")}</Label>
          <select id="track" name="track" defaultValue={f.track ?? ""} className={selectCls} data-testid="guide-track">
            <option value="">{t("all")}</option>
            <option value="A">{t("trackA")}</option>
            <option value="B">{t("trackB")}</option>
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="citizenship">{t("citizenship")}</Label>
          <select id="citizenship" name="citizenship" defaultValue={f.citizenship ?? ""} className={selectCls} data-testid="guide-citizenship">
            <option value="">{t("all")}</option>
            <option value="RU">{t("RU")}</option>
            <option value="UA">{t("UA")}</option>
          </select>
        </div>
        <div className="sm:col-span-4"><Button type="submit">{t("apply")}</Button></div>
      </form>

      {guides.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {guides.map((g) => (
            <li key={g.id} data-testid="guide-card" data-slug={g.slug}>
              <Card className="h-full">
                <CardContent className="flex h-full flex-col gap-2 p-4 sm:p-4">
                  <Link href={`/guides/${g.slug}`} className="font-medium hover:underline">{g.title}</Link>
                  {g.summary && <p className="text-sm text-muted-foreground">{g.summary}</p>}
                  <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1 text-xs text-muted-foreground">
                    {g.track && <Badge variant="grey">{t(g.track === "A" ? "trackA" : "trackB")}</Badge>}
                    {g.citizenship && <Badge variant="grey">{t(g.citizenship)}</Badge>}
                    {g.isDraft && <Badge variant="amber">{t("draft")}</Badge>}
                    <span>{t("lastChecked", { date: format.dateTime(g.lastCheckedAt, { dateStyle: "medium" }) })}</span>
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <section className="flex flex-col gap-3" aria-labelledby="faq">
        <h2 id="faq" className="text-xl font-semibold">{t("faqTitle")}</h2>
        <Accordion type="multiple" className="rounded-lg border bg-card px-4">
          {FAQ.map((k) => (
            <AccordionItem key={k} value={k}>
              <AccordionTrigger>{t(`faq.${k}.q`)}</AccordionTrigger>
              <AccordionContent>{t(`faq.${k}.a`)}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>
    </div>
  );
}
