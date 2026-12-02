import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ArrowRight, BadgeCheck, CalendarCheck, Compass, FileCheck2, GraduationCap, Plane, ShieldCheck, Tag, Users } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "home" });
  return { title: { absolute: t("metaTitle") }, description: t("subtitle") };
}

const STEPS = [
  { key: "orient", icon: Compass },
  { key: "documents", icon: FileCheck2 },
  { key: "apply", icon: GraduationCap },
  { key: "arrive", icon: Plane },
] as const;
const TRUST = [
  { key: "public", icon: BadgeCheck },
  { key: "prices", icon: Tag },
  { key: "humans", icon: Users },
  { key: "privacy", icon: ShieldCheck },
] as const;

/** P1 home: hero, the two tracks, four steps, trust strip. No testimonials here (see /stories). */
export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("home");
  const tc = await getTranslations("compliance");

  return (
    <>
      <section className="border-b bg-gradient-to-b from-accent/60 to-background">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-14 sm:py-20">
          <p className="text-sm font-medium text-primary">{t("eyebrow")}</p>
          <h1 className="max-w-3xl text-3xl font-semibold tracking-tight text-balance sm:text-5xl">{t("title")}</h1>
          <p className="max-w-2xl text-lg text-muted-foreground">{t("subtitle")}</p>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg" data-testid="home-quiz"><Link href="/quiz">{t("ctaQuiz")}<ArrowRight aria-hidden /></Link></Button>
            <Button asChild size="lg" variant="outline" data-testid="home-book"><Link href="/book"><CalendarCheck aria-hidden />{t("ctaBook")}</Link></Button>
          </div>
          <p className="text-sm">
            <Link href="/free-checklist" className="text-primary underline underline-offset-4" data-testid="home-checklist">{t("ctaChecklist")}</Link>
          </p>
        </div>
      </section>

      <section className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-14" aria-labelledby="tracks">
        <h2 id="tracks" className="text-2xl font-semibold tracking-tight">{t("tracksTitle")}</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {(["A", "B"] as const).map((k) => (
            <Card key={k} className="flex flex-col" data-testid={`track-card-${k}`}>
              <CardContent className="flex flex-1 flex-col gap-3 p-6 sm:p-6">
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{t(`track${k}.label`)}</p>
                <h3 className="text-xl font-semibold">{t(`track${k}.title`)}</h3>
                <p className="text-muted-foreground">{t(`track${k}.body`)}</p>
                <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
                  {[0, 1, 2].map((i) => <li key={i}>{t(`track${k}.points.${i}`)}</li>)}
                </ul>
                <div className="mt-auto flex flex-wrap gap-2 pt-2">
                  <Button asChild><Link href={`/sign-up?track=${k}`}>{t(`track${k}.cta`)}</Link></Button>
                  <Button asChild variant="ghost"><Link href={`/pricing?track=${k}`}>{t("seePrices")}</Link></Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section className="border-y bg-card" aria-labelledby="how">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-14">
          <h2 id="how" className="text-2xl font-semibold tracking-tight">{t("stepsTitle")}</h2>
          <ol className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(({ key, icon: Icon }, i) => (
              <li key={key} className="flex flex-col gap-2">
                <span className="flex size-10 items-center justify-center rounded-full bg-accent text-primary"><Icon className="size-5" aria-hidden /></span>
                <h3 className="font-semibold"><span className="sr-only">{i + 1}. </span>{t(`steps.${key}.title`)}</h3>
                <p className="text-sm text-muted-foreground">{t(`steps.${key}.body`)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-14" aria-labelledby="trust">
        <h2 id="trust" className="text-2xl font-semibold tracking-tight">{t("trustTitle")}</h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {TRUST.map(({ key, icon: Icon }) => (
            <li key={key} className="flex gap-3 rounded-lg border p-4">
              <Icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
              <div>
                <p className="font-medium">{t(`trust.${key}.title`)}</p>
                <p className="text-sm text-muted-foreground">{t(`trust.${key}.body`)}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground">{tc("guidanceNote")} {tc("noGuarantee")}</p>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-6">
        <Card className="border-primary/40 bg-accent/40">
          <CardContent className="flex flex-col gap-4 p-6 sm:p-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-lg font-semibold">{t("finalTitle")}</p>
              <p className="text-sm text-muted-foreground">{t("finalBody")}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild><Link href="/quiz">{t("ctaQuiz")}</Link></Button>
              <Button asChild variant="outline"><Link href="/book">{t("ctaBook")}</Link></Button>
            </div>
          </CardContent>
        </Card>
      </section>
    </>
  );
}
