import type { Metadata } from "next";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { ExternalLink, Search } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ProgramDrawer } from "@/components/programs/program-drawer";
import { SaveToShortlist } from "@/components/programs/save-button";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { cn, formatEur, tr } from "@/lib/utils";
import { FIELDS } from "@/server/quiz/quiz";
import { CITIES, getProgram, listPrograms, parseFinder, programWindows, type FinderFilter } from "@/server/programs/finder";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "programs" });
  return { title: t("metaTitle"), description: t("intro") };
}

function href(f: FinderFilter, extra: Record<string, string | number | undefined> = {}) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries({ q: f.q, field: f.field, degree: f.degree, language: f.language, city: f.city, page: f.page > 1 ? f.page : undefined, ...extra })) {
    if (v !== undefined && v !== "") p.set(k, String(v));
  }
  const s = p.toString();
  return `/programs${s ? `?${s}` : ""}`;
}

const selectCls = "h-10 w-full rounded-md border bg-background px-3 text-sm";

/** P2: program finder with URL filters, pagination and a detail drawer (`?program=`). */
export default async function ProgramsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const f = parseFinder(sp);
  const t = await getTranslations("programs");
  const tf = await getTranslations("fields");
  const format = await getFormatter();
  const user = await getCurrentUser();
  const { total, programs, pages } = await listPrograms(f);
  const openId = typeof sp.program === "string" ? sp.program : undefined;
  const open = openId ? await getProgram(openId) : null;
  const isStudent = user?.role === "STUDENT";
  const saved = open && isStudent ? !!(await db.shortlist.findFirst({ where: { userId: user.id, programId: open.id, deletedAt: null } })) : false;
  const anyFilter = !!(f.q || f.field || f.degree || f.language || f.city);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8 px-4 py-10">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="max-w-2xl text-muted-foreground">{t("intro")}</p>
        <p className="text-sm">
          <Link href="/quiz" className="text-primary underline-offset-4 hover:underline">{t("quizHint")}</Link>
        </p>
      </header>

      <form method="get" className="grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2 lg:grid-cols-6" data-testid="program-filters" aria-label={t("filters")}>
        <div className="flex flex-col gap-1.5 lg:col-span-2">
          <Label htmlFor="q">{t("search")}</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input id="q" name="q" defaultValue={f.q} placeholder={t("searchPlaceholder")} className="pl-9" />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="field">{t("field")}</Label>
          <select id="field" name="field" defaultValue={f.field ?? ""} className={selectCls} data-testid="filter-field">
            <option value="">{t("any")}</option>
            {FIELDS.map((x) => <option key={x} value={x}>{tf(x)}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="degree">{t("degree")}</Label>
          <select id="degree" name="degree" defaultValue={f.degree ?? ""} className={selectCls} data-testid="filter-degree">
            <option value="">{t("any")}</option>
            <option value="BACHELOR">{t("degrees.BACHELOR")}</option>
            <option value="MASTER">{t("degrees.MASTER")}</option>
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="language">{t("language")}</Label>
          <select id="language" name="language" defaultValue={f.language ?? ""} className={selectCls} data-testid="filter-language">
            <option value="">{t("any")}</option>
            {(["EN", "DE", "DE_EN"] as const).map((x) => <option key={x} value={x}>{t(`languages.${x}`)}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="city">{t("city")}</Label>
          <select id="city" name="city" defaultValue={f.city ?? ""} className={selectCls} data-testid="filter-city">
            <option value="">{t("any")}</option>
            {CITIES.map((x) => <option key={x} value={x}>{t(`cities.${x}`)}</option>)}
          </select>
        </div>
        <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-6">
          <Button type="submit" data-testid="filter-apply">{t("apply")}</Button>
          {anyFilter && <Button asChild variant="ghost"><Link href="/programs">{t("reset")}</Link></Button>}
          <p className="ml-auto text-sm text-muted-foreground" role="status" data-testid="program-count">{t("count", { count: total })}</p>
        </div>
      </form>

      {programs.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground" data-testid="programs-empty">{t("empty")}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {programs.map((p) => (
            <li key={p.id} data-testid="program-row" data-program={p.id}>
              <Card>
                <CardContent className="flex flex-col gap-3 p-4 sm:p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 flex-col gap-1">
                    <p className="font-medium">{tr(p.name, locale)}</p>
                    <p className="text-sm text-muted-foreground">{p.university.name} · {t(`cities.${p.university.city}`)}</p>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant="grey">{t(`degrees.${p.degree}`)}</Badge>
                      <Badge variant="grey">{t(`languages.${p.language}`)}</Badge>
                      <Badge variant="grey">{tf(p.field)}</Badge>
                    </div>
                  </div>
                  <Button asChild variant="outline" size="sm" className="shrink-0">
                    <Link href={href(f, { program: p.id })} scroll={false} data-testid="program-open">{t("details")}</Link>
                  </Button>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {pages > 1 && (
        <nav aria-label={t("pagination")} className="flex items-center justify-center gap-2" data-testid="pagination">
          {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
            <Link
              key={n}
              href={href({ ...f, page: n })}
              aria-current={n === f.page ? "page" : undefined}
              className={cn("inline-flex size-9 items-center justify-center rounded-md border text-sm", n === f.page ? "bg-primary text-primary-foreground" : "hover:bg-muted")}
            >
              {n}
            </Link>
          ))}
        </nav>
      )}

      <p className="text-xs text-muted-foreground">{t("disclaimer")}</p>

      {open && (
        <ProgramDrawer title={tr(open.name, locale)} subtitle={`${open.university.name} · ${t(`cities.${open.university.city}`)}`} closeHref={href(f)}>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <div><dt className="text-muted-foreground">{t("degree")}</dt><dd>{t(`degrees.${open.degree}`)}</dd></div>
            <div><dt className="text-muted-foreground">{t("language")}</dt><dd>{t(`languages.${open.language}`)}</dd></div>
            <div><dt className="text-muted-foreground">{t("field")}</dt><dd>{tf(open.field)}</dd></div>
            <div><dt className="text-muted-foreground">{t("tuition")}</dt><dd>{t("perSemester", { amount: formatEur(Math.round(Number(open.tuitionNonEuEur) * 100), locale) })}</dd></div>
          </dl>
          <section className="flex flex-col gap-2" data-testid="program-requirements">
            <h3 className="font-medium">{t("requirements")}</h3>
            <ul className="list-disc pl-5 text-sm">
              {open.germanRequired && <li>{t("germanReq", { level: open.germanRequired })}</li>}
              {open.englishRequired && <li>{t("englishReq", { level: open.englishRequired })}</li>}
              <li>{t(open.degree === "MASTER" ? "reqMaster" : "reqBachelor")}</li>
            </ul>
          </section>
          <section className="flex flex-col gap-2" data-testid="program-windows">
            <h3 className="font-medium">{t("windows")}</h3>
            <ul className="flex flex-col gap-2 text-sm">
              {programWindows(open).map(([sem, w]) => (
                <li key={sem} className="rounded-md border p-3">
                  <p className="flex items-center gap-2 font-medium">
                    {t(sem.endsWith("W") ? "winter" : "summer", { year: sem.slice(0, 4) })}
                    {w.verify && <Badge variant="amber">{t("verify")}</Badge>}
                  </p>
                  <p className="text-muted-foreground">
                    {t("applyBetween", { start: format.dateTime(new Date(w.start), { dateStyle: "medium" }), end: format.dateTime(new Date(w.end), { dateStyle: "medium" }) })}
                  </p>
                  {w.admissionEnd && <p className="text-muted-foreground">{t("admissionEnd", { date: format.dateTime(new Date(w.admissionEnd), { dateStyle: "medium" }) })}</p>}
                </li>
              ))}
            </ul>
          </section>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <a href={open.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
              <ExternalLink className="size-3" aria-hidden />{t("source")}
            </a>
            <span data-testid="program-last-checked">{t("lastChecked", { date: format.dateTime(open.lastCheckedAt, { dateStyle: "medium" }) })}</span>
          </p>
          {(!user || isStudent) && <SaveToShortlist programId={open.id} saved={saved} autoSave={sp.save === "1" && isStudent} returnPath={href(f, { program: open.id })} />}
          {isStudent && saved && (
            <Link href="/app/choice" className="text-sm text-primary underline-offset-4 hover:underline">{t("openChoice")}</Link>
          )}
        </ProgramDrawer>
      )}
    </div>
  );
}
