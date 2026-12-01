import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { Inbox } from "lucide-react";
import { PageHeader, EmptyState } from "@/components/app/states";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { requireUser } from "@/lib/session";
import { listOfficeCases } from "@/server/cases/office-cases";
import { cn, tr } from "@/lib/utils";
import { semesterLabel } from "@/lib/semester";

// TODO(mvp): M8 adds saved views, sorting by risk/deadline, bulk assign and the live queue.
export default async function CasesPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ review?: string; track?: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const user = await requireUser();
  const t = await getTranslations("cases");
  const ts = await getTranslations("stages");
  const format = await getFormatter();
  const track = sp.track === "A" || sp.track === "B" ? sp.track : undefined;
  const now = new Date();
  const cases = await listOfficeCases(user, { needsReview: sp.review === "1", track });

  const link = (patch: Record<string, string | undefined>) => {
    const q = new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `/office/cases${q.size ? `?${q}` : ""}`;
  };
  const chip = (active: boolean) => cn("rounded-full border px-3 py-1.5 text-sm", active ? "border-primary bg-accent text-accent-foreground" : "hover:bg-muted");

  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      <div className="mb-4 flex flex-wrap gap-2">
        <Link className={chip(!sp.review && !track)} href="/office/cases">{t("filters.all")}</Link>
        <Link className={chip(sp.review === "1")} href={link({ review: sp.review === "1" ? undefined : "1" })} data-testid="filter-review">{t("filters.needsReview")}</Link>
        <Link className={chip(track === "A")} href={link({ track: track === "A" ? undefined : "A" })}>{t("filters.trackA")}</Link>
        <Link className={chip(track === "B")} href={link({ track: track === "B" ? undefined : "B" })}>{t("filters.trackB")}</Link>
      </div>
      {cases.length === 0 ? (
        <EmptyState icon={Inbox} title={t("empty")} />
      ) : (
        <Card>
          <Table>
            <THead>
              <TR>
                <TH>{t("cols.student")}</TH>
                <TH>{t("cols.track")}</TH>
                <TH>{t("cols.target")}</TH>
                <TH>{t("cols.stage")}</TH>
                <TH>{t("cols.toReview")}</TH>
                <TH>{t("cols.agent")}</TH>
                <TH>{t("cols.updated")}</TH>
              </TR>
            </THead>
            <TBody>
              {cases.map((c) => (
                <TR key={c.id} data-testid="case-row">
                  <TD>
                    <Link href={`/office/cases/${c.id}`} className="font-medium text-primary underline-offset-4 hover:underline">{c.student.name || c.student.email}</Link>
                    {c.isException && <Badge variant="red" className="ml-2">{t("exception")}</Badge>}
                  </TD>
                  <TD>{c.track}</TD>
                  <TD className="max-w-64">
                    <span className="line-clamp-2">
                      {c.targetProgram ? `${tr(c.targetProgram.name, locale)} · ${c.targetProgram.university.name}` : c.targetErasmusPartner?.hostUniversityName ?? "—"}
                    </span>
                    <span className="text-xs text-muted-foreground">{semesterLabel(c.targetSemester, locale)}</span>
                  </TD>
                  <TD>{ts(c.stage)}</TD>
                  <TD>{c._count.documents > 0 ? <Badge variant="amber" data-testid="review-count">{c._count.documents}</Badge> : "—"}</TD>
                  <TD>{c.assignedAgent?.name ?? t("unassigned")}</TD>
                  <TD className="whitespace-nowrap text-muted-foreground">{format.relativeTime(c.updatedAt, now)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      )}
    </>
  );
}
