import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { Compass, ExternalLink, ListChecks } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/app/states";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { SavePartner, ShortlistActions } from "@/components/choice/shortlist-actions";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { formatEur, tr } from "@/lib/utils";
import { getStudentCase } from "@/server/cases/student-case";
import { latestQuizResult } from "@/server/quiz/service";
import { listShortlist } from "@/server/shortlist/service";
import { programWindows } from "@/server/programs/finder";

const MAX_COMPARE = 3;
const selectCls = "h-10 rounded-md border bg-background px-3 text-sm";

/** S3 Orientation & choice: quiz results, shortlist, compare (≤3) and "set as target". */
export default async function ChoicePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ compare?: string | string[]; country?: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in`);
  const c = await getStudentCase(user.id);
  if (!c) redirect(`/${locale}/app`);
  const t = await getTranslations("choice");
  const tn = await getTranslations("app.nav");
  const shortlist = await listShortlist(user.id);
  const compareIds = (Array.isArray(sp.compare) ? sp.compare : sp.compare ? sp.compare.split(",") : []).slice(0, MAX_COMPARE);

  return (
    <>
      <PageHeader title={tn("choice")} description={t(c.track === "A" ? "introA" : "introB")} />
      <div className="flex flex-col gap-6">
        <CurrentTarget c={c} locale={locale} />
        {c.track === "A" ? (
          <>
            <QuizCard userId={user.id} />
            <ProgramShortlist items={shortlist.filter((s) => s.program)} targetId={c.targetProgramId} compareIds={compareIds} locale={locale} />
          </>
        ) : (
          <>
            <PartnerShortlist items={shortlist.filter((s) => s.erasmusPartner)} targetId={c.targetErasmusPartnerId} />
            <PartnerList userId={user.id} saved={new Set(shortlist.map((s) => s.erasmusPartnerId).filter(Boolean) as string[])} country={sp.country} />
          </>
        )}
      </div>
    </>
  );
}

type StudentCase = NonNullable<Awaited<ReturnType<typeof getStudentCase>>>;

async function CurrentTarget({ c, locale }: { c: StudentCase; locale: string }) {
  const t = await getTranslations("choice");
  const name = c.track === "A" ? (c.targetProgram ? `${tr(c.targetProgram.name, locale)} · ${c.targetProgram.university.name}` : null) : c.targetErasmusPartner?.hostUniversityName ?? null;
  return (
    <Card data-testid="current-target">
      <CardContent className="flex flex-col gap-1 p-4 sm:p-4">
        <p className="text-sm text-muted-foreground">{t("currentTarget")}</p>
        <p className="font-medium" data-testid="current-target-name">{name ?? t("noTarget")}</p>
      </CardContent>
    </Card>
  );
}

async function QuizCard({ userId }: { userId: string }) {
  const t = await getTranslations("choice");
  const tf = await getTranslations("fields");
  const quiz = await latestQuizResult(userId);
  if (!quiz) {
    return (
      <EmptyState icon={Compass} title={t("noQuiz")} body={t("noQuizBody")}>
        <Button asChild><Link href="/quiz">{t("takeQuiz")}</Link></Button>
      </EmptyState>
    );
  }
  return (
    <Card data-testid="choice-quiz">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <CardTitle className="text-base">{t("quizTitle")}</CardTitle>
        <div className="flex gap-2">
          <Button asChild size="sm" variant="outline"><Link href={`/quiz/result/${quiz.id}`}>{t("quizOpen")}</Link></Button>
          <Button asChild size="sm" variant="ghost"><Link href="/quiz">{t("quizRetake")}</Link></Button>
        </div>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2 pt-0">
        {quiz.suggestedFields.map((f) => (
          <Link key={f} href={`/programs?field=${f}`} className="rounded-full border px-3 py-1 text-sm hover:bg-muted" data-testid="choice-field">{tf(f)}</Link>
        ))}
      </CardContent>
    </Card>
  );
}

type Item = Awaited<ReturnType<typeof listShortlist>>[number];

async function ProgramShortlist({ items, targetId, compareIds, locale }: { items: Item[]; targetId: string | null; compareIds: string[]; locale: string }) {
  const t = await getTranslations("choice");
  const tp = await getTranslations("programs");
  const tf = await getTranslations("fields");
  const format = await getFormatter();
  if (!items.length) {
    return (
      <EmptyState icon={ListChecks} title={t("emptyShortlist")} body={t("emptyShortlistBody")}>
        <Button asChild><Link href="/programs">{t("findPrograms")}</Link></Button>
      </EmptyState>
    );
  }
  const compared = compareIds.map((id) => items.find((i) => i.id === id)).filter((x): x is Item => !!x);
  return (
    <>
      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <CardTitle className="text-base">{t("shortlist", { count: items.length })}</CardTitle>
          <Button asChild size="sm" variant="outline"><Link href="/programs">{t("findPrograms")}</Link></Button>
        </CardHeader>
        <CardContent className="pt-0">
          <form method="get" className="flex flex-col gap-3" data-testid="compare-form">
            <ul className="flex flex-col divide-y">
              {items.map((s) => {
                const p = s.program!;
                const isTarget = p.id === targetId;
                const name = tr(p.name, locale);
                return (
                  <li key={s.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between" data-testid="choice-item" data-program={p.id}>
                    <label className="flex min-w-0 items-start gap-3">
                      <input type="checkbox" name="compare" value={s.id} defaultChecked={compareIds.includes(s.id)} className="mt-1 size-4" data-testid="compare-check" />
                      <span className="flex min-w-0 flex-col">
                        <span className="font-medium">
                          {name} {isTarget && <Badge variant="green" className="ml-1" data-testid="target-badge">{t("target")}</Badge>}
                        </span>
                        <span className="text-sm text-muted-foreground">{p.university.name} · {tp(`cities.${p.university.city}`)}</span>
                      </span>
                    </label>
                    <ShortlistActions id={s.id} isTarget={isTarget} name={name} />
                  </li>
                );
              })}
            </ul>
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" variant="outline" size="sm" data-testid="compare-submit">{t("compare")}</Button>
              <span className="text-xs text-muted-foreground">{t("compareHint", { max: MAX_COMPARE })}</span>
            </div>
          </form>
        </CardContent>
      </Card>

      {compared.length > 1 && (
        <Card data-testid="compare-view">
          <CardHeader><CardTitle className="text-base">{t("compareTitle")}</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto pt-0">
            <table className="w-full min-w-[32rem] border-collapse text-sm">
              <caption className="sr-only">{t("compareTitle")}</caption>
              <thead>
                <tr>
                  <th scope="col" className="w-36 p-2 text-left font-normal text-muted-foreground"><span className="sr-only">{t("criterion")}</span></th>
                  {compared.map((s) => <th key={s.id} scope="col" className="p-2 text-left align-top font-medium" data-testid="compare-col">{tr(s.program!.name, locale)}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y">
                {[
                  [t("university"), (s: Item) => s.program!.university.name],
                  [tp("city"), (s: Item) => tp(`cities.${s.program!.university.city}`)],
                  [tp("degree"), (s: Item) => tp(`degrees.${s.program!.degree}`)],
                  [tp("language"), (s: Item) => tp(`languages.${s.program!.language}`)],
                  [tp("field"), (s: Item) => tf(s.program!.field)],
                  [tp("requirements"), (s: Item) => [s.program!.germanRequired && tp("germanReq", { level: s.program!.germanRequired }), s.program!.englishRequired && tp("englishReq", { level: s.program!.englishRequired })].filter(Boolean).join(" · ") || "—"],
                  [tp("tuition"), (s: Item) => tp("perSemester", { amount: formatEur(Math.round(Number(s.program!.tuitionNonEuEur) * 100), locale) })],
                  [
                    t("nextWindow"),
                    (s: Item) => {
                      const now = new Date().toISOString().slice(0, 10);
                      const w = programWindows(s.program!).find(([, w]) => w.end >= now);
                      return w ? tp("applyBetween", { start: format.dateTime(new Date(w[1].start), { dateStyle: "medium" }), end: format.dateTime(new Date(w[1].end), { dateStyle: "medium" }) }) : "—";
                    },
                  ],
                ].map(([label, get]) => (
                  <tr key={label as string}>
                    <th scope="row" className="p-2 text-left align-top font-normal text-muted-foreground">{label as string}</th>
                    {compared.map((s) => <td key={s.id} className="p-2 align-top">{(get as (s: Item) => string)(s)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </>
  );
}

async function PartnerShortlist({ items, targetId }: { items: Item[]; targetId: string | null }) {
  const t = await getTranslations("choice");
  if (!items.length) return <EmptyState icon={ListChecks} title={t("emptyPartners")} body={t("emptyPartnersBody")} />;
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{t("shortlist", { count: items.length })}</CardTitle></CardHeader>
      <CardContent className="pt-0">
        <ul className="flex flex-col divide-y">
          {items.map((s) => {
            const p = s.erasmusPartner!;
            const isTarget = p.id === targetId;
            return (
              <li key={s.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between" data-testid="choice-item" data-partner={p.id}>
                <span className="flex flex-col">
                  <span className="font-medium">{p.hostUniversityName} {isTarget && <Badge variant="green" className="ml-1" data-testid="target-badge">{t("target")}</Badge>}</span>
                  <span className="text-sm text-muted-foreground">{t(`countries.${p.country}`)} · {p.languageRequirement}</span>
                </span>
                <ShortlistActions id={s.id} isTarget={isTarget} name={p.hostUniversityName} />
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}

async function PartnerList({ userId, saved, country }: { userId: string; saved: Set<string>; country?: string }) {
  const t = await getTranslations("choice");
  const format = await getFormatter();
  const profile = await db.studentProfile.findUnique({ where: { userId }, include: { homeUniversity: true } });
  if (!profile?.homeUniversity) {
    return (
      <EmptyState icon={Compass} title={t("noHome")} body={t("noHomeBody")}>
        <Button asChild><Link href="/app/profile">{t("openProfile")}</Link></Button>
      </EmptyState>
    );
  }
  const all = await db.erasmusPartner.findMany({ where: { homeUniversityId: profile.homeUniversityId! }, orderBy: { hostUniversityName: "asc" } });
  const countries = [...new Set(all.map((p) => p.country))].sort();
  const partners = country && countries.includes(country) ? all.filter((p) => p.country === country) : all;
  return (
    <Card data-testid="partner-list">
      <CardHeader className="flex flex-col gap-3">
        <CardTitle className="text-base">{t("partnersTitle", { home: profile.homeUniversity.name })}</CardTitle>
        <form method="get" className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="country">{t("country")}</Label>
            <select id="country" name="country" defaultValue={country ?? ""} className={selectCls} data-testid="partner-country">
              <option value="">{t("allCountries")}</option>
              {countries.map((x) => <option key={x} value={x}>{t(`countries.${x}`)}</option>)}
            </select>
          </div>
          <Button type="submit" variant="outline" size="sm">{t("filter")}</Button>
        </form>
      </CardHeader>
      <CardContent className="pt-0">
        <ul className="flex flex-col divide-y">
          {partners.map((p) => (
            <li key={p.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between" data-testid="partner-row" data-partner={p.id}>
              <div className="flex flex-col">
                <span className="font-medium">{p.hostUniversityName}</span>
                <span className="text-sm text-muted-foreground">
                  {t(`countries.${p.country}`)} · {t("places", { count: p.places })} · {p.languageRequirement}
                </span>
                <span className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                  {p.hostDeadline && <span>{t("hostDeadline", { date: format.dateTime(p.hostDeadline, { dateStyle: "medium" }) })}</span>}
                  <a href={p.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline"><ExternalLink className="size-3" aria-hidden />{t("website")}</a>
                </span>
              </div>
              <SavePartner partnerId={p.id} saved={saved.has(p.id)} />
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
