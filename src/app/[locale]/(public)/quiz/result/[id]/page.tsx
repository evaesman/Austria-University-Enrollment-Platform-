import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Sparkles } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/session";
import { readAnonId } from "@/lib/anon";
import { db } from "@/lib/db";
import { tr } from "@/lib/utils";
import { quizResultFor, type RankingEntry } from "@/server/quiz/service";

export const dynamic = "force-dynamic";

/** P3 result: three suggested fields and matching programs, each with its reasons. */
export default async function QuizResultPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("quiz");
  const tf = await getTranslations("fields");
  const user = await getCurrentUser();
  const result = await quizResultFor(id, { userId: user?.id, anonId: await readAnonId() });
  if (!result) notFound();
  const ranking = ((result.ranking ?? []) as RankingEntry[]).slice(0, 6);
  const programs = await db.program.findMany({ where: { id: { in: ranking.map((r) => r.programId) } }, include: { university: true } });
  const byId = new Map(programs.map((p) => [p.id, p]));

  return (
    <section className="mx-auto flex max-w-3xl flex-col gap-8 px-4 py-10" data-testid="quiz-result">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{t("result.title")}</h1>
        <p className="text-muted-foreground">{t("result.intro")}</p>
      </header>

      <div className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{t("result.fields")}</h2>
        <ol className="grid gap-3 sm:grid-cols-3">
          {result.suggestedFields.map((f, i) => (
            <li key={f} className="rounded-lg border bg-card p-4" data-testid="suggested-field" data-field={f}>
              <span className="text-xs text-muted-foreground">{i + 1}.</span>
              <p className="font-medium">{tf(f)}</p>
              <p className="mt-1 text-sm text-muted-foreground">{t(`fieldBlurb.${f}`)}</p>
            </li>
          ))}
        </ol>
      </div>

      <div className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{t("result.programs")}</h2>
        {ranking.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("result.noPrograms")}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {ranking.map((r) => {
              const p = byId.get(r.programId);
              if (!p) return null;
              return (
                <li key={r.programId} data-testid="matched-program">
                  <Card>
                    <CardContent className="flex flex-col gap-2 p-4 sm:p-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex flex-col gap-1">
                        <p className="font-medium">{tr(p.name, locale)}</p>
                        <p className="text-sm text-muted-foreground">{p.university.name} · {p.university.city}</p>
                        {r.aiReason ? (
                          <p className="flex items-start gap-1.5 text-sm">
                            <Badge variant="secondary" className="shrink-0" title={t("result.aiTitle")}><Sparkles className="size-3" aria-hidden />{t("result.ai")}</Badge>
                            {r.aiReason}
                          </p>
                        ) : null}
                        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          {r.reasons.map((code) => (
                            <li key={code}>{t(`reasons.${code}`, { field: tf(p.field), city: p.university.city, level: p.germanRequired ?? "C1" })}</li>
                          ))}
                        </ul>
                      </div>
                      <Button asChild size="sm" variant="outline" className="shrink-0">
                        <Link href={`/programs?program=${p.id}`}>{t("result.details")}</Link>
                      </Button>
                    </CardContent>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
        <p className="text-xs text-muted-foreground">{t("result.disclaimer")}</p>
      </div>

      <Card className="border-primary/40 bg-accent/40">
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <p className="font-medium">{user ? t("result.ctaSignedIn") : t("result.cta")}</p>
          <div className="flex flex-wrap gap-2">
            {user ? (
              <Button asChild><Link href="/app/choice">{t("result.openChoice")}</Link></Button>
            ) : (
              <Button asChild data-testid="quiz-signup"><Link href="/sign-up?track=A">{t("result.signUp")}</Link></Button>
            )}
            <Button asChild variant="outline"><Link href="/book">{t("result.book")}</Link></Button>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
