import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { Plus } from "lucide-react";
import { PageHeader, EmptyState } from "@/components/app/states";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { StatusChip } from "@/components/app/status-chip";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { can } from "@/lib/permissions";
import { tr, cn } from "@/lib/utils";
import { isDueForReview } from "@/server/rules/review";

export default async function RulesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ track?: string; status?: string; review?: string; q?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const user = await requireUser();
  const t = await getTranslations("rules");
  const tc = await getTranslations("common");
  const format = await getFormatter();

  const status = sp.status && ["DRAFT", "PUBLISHED", "ARCHIVED"].includes(sp.status) ? sp.status : undefined;
  const rows = await db.rule.findMany({
    where: {
      ...(sp.track === "A" || sp.track === "B" ? { track: sp.track } : {}),
      ...(status ? { status: status as "DRAFT" } : { status: { not: "ARCHIVED" } }),
      ...(sp.q ? { key: { contains: sp.q, mode: "insensitive" } } : {}),
    },
    include: { owner: { select: { name: true } } },
    orderBy: [{ track: "asc" }, { key: "asc" }, { version: "desc" }],
  });
  const now = new Date();
  const list = sp.review === "due" ? rows.filter((r) => isDueForReview(r, now)) : rows;
  const dueCount = rows.filter((r) => r.status === "PUBLISHED" && isDueForReview(r, now)).length;

  const filterLink = (patch: Record<string, string | undefined>) => {
    const q = new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `/office/rules${q.size ? `?${q}` : ""}`;
  };
  const chip = (active: boolean) => cn("rounded-full border px-3 py-1.5 text-sm", active ? "border-primary bg-accent text-accent-foreground" : "hover:bg-muted");

  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        actions={can(user, "rules:write") && (
          <Button asChild><Link href="/office/rules/new"><Plus aria-hidden />{t("newRule")}</Link></Button>
        )}
      />
      <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label={tc("filter")}>
        <Link href={filterLink({ track: undefined })} className={chip(!sp.track)}>{tc("all")}</Link>
        <Link href={filterLink({ track: "A" })} className={chip(sp.track === "A")}>{t("trackA")}</Link>
        <Link href={filterLink({ track: "B" })} className={chip(sp.track === "B")}>{t("trackB")}</Link>
        <span className="mx-1 h-6 w-px bg-border" aria-hidden />
        {(["PUBLISHED", "DRAFT", "ARCHIVED"] as const).map((s) => (
          <Link key={s} href={filterLink({ status: sp.status === s ? undefined : s })} className={chip(sp.status === s)}>{t(`status.${s}`)}</Link>
        ))}
        <span className="mx-1 h-6 w-px bg-border" aria-hidden />
        <Link href={filterLink({ review: sp.review === "due" ? undefined : "due" })} className={chip(sp.review === "due")} data-testid="filter-due">
          {t("dueForReview")} {dueCount > 0 && <Badge variant="red" className="ml-1">{dueCount}</Badge>}
        </Link>
        <form className="ml-auto" action="">
          <input type="search" name="q" defaultValue={sp.q} placeholder={t("searchKey")} aria-label={t("searchKey")} className="h-9 rounded-md border bg-card px-3 text-sm" />
        </form>
      </div>
      {list.length === 0 ? (
        <EmptyState title={t("empty")} />
      ) : (
        <Card>
          <Table>
            <THead>
              <TR>
                <TH>{t("key")}</TH>
                <TH>{t("ruleTitle")}</TH>
                <TH>{t("track")}</TH>
                <TH>{t("statusCol")}</TH>
                <TH>{t("lastCheckedCol")}</TH>
                <TH>{t("owner")}</TH>
              </TR>
            </THead>
            <TBody>
              {list.map((r) => {
                const due = isDueForReview(r, now);
                return (
                  <TR key={r.id} data-testid="rule-row" data-key={r.key}>
                    <TD className="font-mono text-xs">
                      <Link href={`/office/rules/${r.id}`} className="text-primary hover:underline">{r.key}</Link>
                      <span className="ml-1 text-muted-foreground">v{r.version}</span>
                    </TD>
                    <TD className="max-w-xs">
                      <span className="line-clamp-2">{tr(r.title, locale)}</span>
                      {r.verify && <Badge variant="amber" className="mt-1">{tc("verify")}</Badge>}
                    </TD>
                    <TD>{r.track}</TD>
                    <TD><StatusChip status={r.status} label={t(`status.${r.status}`)} /></TD>
                    <TD className="whitespace-nowrap">
                      {format.dateTime(r.lastCheckedAt, { dateStyle: "medium" })}
                      {due && <Badge variant="red" className="ml-2">{t("due")}</Badge>}
                    </TD>
                    <TD>{r.owner?.name ?? "—"}</TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        </Card>
      )}
    </>
  );
}
