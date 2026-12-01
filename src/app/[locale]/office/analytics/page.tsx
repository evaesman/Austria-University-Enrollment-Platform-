import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { Download, FlaskConical } from "lucide-react";
import { PageHeader } from "@/components/app/states";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { requireUser } from "@/lib/session";
import { AI_SHARE_TARGET, buildReport, parseRange } from "@/server/analytics/report";
import { BarList, WeeklyLineChart } from "@/components/analytics/charts";
import { formatEur } from "@/lib/utils";

export default async function AnalyticsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ from?: string; to?: string; track?: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireUser(["ADMIN"]);
  const sp = await searchParams;
  const t = await getTranslations("analytics");
  const ts = await getTranslations("stages");
  const td = await getTranslations("documents.templateLabels");
  const format = await getFormatter();
  const range = parseRange(sp);
  const r = await buildReport(range);
  const day = (d: Date) => d.toISOString().slice(0, 10);
  const pct = (v: number) => format.number(v, { style: "percent", maximumFractionDigits: 0 });
  const weekLabel = (d: Date) => format.dateTime(d, { day: "numeric", month: "short", timeZone: "UTC" });
  const query = new URLSearchParams({ from: day(range.from), to: day(range.to), ...(range.track ? { track: range.track } : {}) });
  const tableLabels = { week: t("table.week"), value: t("table.value"), detail: t("table.detail"), show: t("table.show") };
  const maxMinutes = Math.max(10, ...r.humanMinutes.map((w) => w.perCase ?? 0));
  const reason = (k: string) => (k === "other" ? t("otherReason") : td.has(k) ? td(k) : k);

  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      <form className="mb-6 flex flex-wrap items-end gap-3" method="get" data-testid="analytics-filters">
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          {t("from")}
          <Input type="date" name="from" defaultValue={day(range.from)} className="h-9 w-auto" />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          {t("to")}
          <Input type="date" name="to" defaultValue={day(range.to)} className="h-9 w-auto" />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          {t("track")}
          <NativeSelect name="track" defaultValue={range.track ?? ""} className="h-9 w-auto" data-testid="analytics-track">
            <option value="">{t("allTracks")}</option>
            <option value="A">{t("trackA")}</option>
            <option value="B">{t("trackB")}</option>
          </NativeSelect>
        </label>
        <Button type="submit" size="sm" variant="outline">{t("apply")}</Button>
        <Button asChild size="sm" variant="ghost">
          <a href={`/api/office/analytics/export?${query}`} data-testid="analytics-csv" download><Download />{t("csv")}</a>
        </Button>
      </form>

      {r.devSample && (
        <p className="mb-4 flex items-start gap-2 rounded-md border border-status-amber/40 bg-status-amber-bg p-3 text-sm" data-testid="dev-sample-note">
          <FlaskConical className="mt-0.5 size-4 shrink-0 text-status-amber" aria-hidden />
          {t("devSample")}
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card className="xl:col-span-2" data-testid="ai-share-card">
          <CardHeader className="flex-row flex-wrap items-baseline justify-between gap-2 space-y-0">
            <div>
              <CardTitle className="text-base">{t("aiShare.title")}</CardTitle>
              <p className="text-sm text-muted-foreground">{t("aiShare.help")}</p>
            </div>
            <p className="text-right">
              <span className="text-2xl font-semibold tabular-nums" data-testid="ai-share-total">{r.aiShareTotal === null ? "—" : pct(r.aiShareTotal)}</span>
              <span className="block text-xs text-muted-foreground">{t("aiShare.total", { accepted: r.aiShareCounts.accepted, total: r.aiShareCounts.total })}</span>
            </p>
          </CardHeader>
          <CardContent>
            <WeeklyLineChart
              testId="ai-share-chart"
              title={t("aiShare.title")}
              points={r.aiShare.map((w) => ({ label: weekLabel(w.week), value: w.share, detail: t("aiShare.point", { accepted: w.accepted, total: w.total }) }))}
              max={1}
              format={pct}
              target={AI_SHARE_TARGET}
              targetLabel={t("aiShare.target", { pct: pct(AI_SHARE_TARGET) })}
              tableLabels={tableLabels}
            />
          </CardContent>
        </Card>

        <Card data-testid="funnel-card">
          <CardHeader>
            <CardTitle className="text-base">{t("funnel.title")}</CardTitle>
            {range.track && <p className="text-xs text-muted-foreground">{t("funnel.trackNote")}</p>}
          </CardHeader>
          <CardContent>
            <BarList
              testId="funnel"
              empty={t("empty")}
              format={(v) => format.number(v)}
              rows={r.funnel.map((f, i) => {
                const prev = i > 0 ? r.funnel[i - 1]!.count : 0;
                return { label: t(`funnel.steps.${f.step}`), value: f.count, note: i > 0 && prev ? t("funnel.conversion", { pct: pct(f.count / prev) }) : undefined };
              })}
            />
          </CardContent>
        </Card>

        <Card data-testid="human-minutes-card">
          <CardHeader>
            <CardTitle className="text-base">{t("humanMinutes.title")}</CardTitle>
            <p className="text-sm text-muted-foreground">{t("humanMinutes.help")}</p>
          </CardHeader>
          <CardContent>
            <WeeklyLineChart
              testId="human-minutes-chart"
              title={t("humanMinutes.title")}
              points={r.humanMinutes.map((w) => ({ label: weekLabel(w.week), value: w.perCase, detail: t("humanMinutes.point", { minutes: Math.round(w.minutes), cases: w.cases }) }))}
              max={Math.ceil(maxMinutes / 10) * 10}
              format={(v) => t("humanMinutes.value", { minutes: Math.round(v) })}
              tableLabels={tableLabels}
            />
          </CardContent>
        </Card>

        <Card data-testid="return-reasons-card">
          <CardHeader><CardTitle className="text-base">{t("returnReasons.title")}</CardTitle></CardHeader>
          <CardContent>
            <BarList testId="return-reasons" empty={t("empty")} format={(v) => format.number(v)} rows={r.returnReasons.map((x) => ({ label: reason(x.label), value: x.count }))} />
          </CardContent>
        </Card>

        <Card data-testid="stage-time-card">
          <CardHeader>
            <CardTitle className="text-base">{t("stageTime.title")}</CardTitle>
            <p className="text-sm text-muted-foreground">{t("stageTime.help")}</p>
          </CardHeader>
          <CardContent>
            <BarList
              testId="stage-time"
              empty={t("empty")}
              format={(v) => t("stageTime.days", { days: format.number(v, { maximumFractionDigits: 1 }) })}
              rows={r.timePerStage.map((s) => ({ label: ts(s.stage), value: s.avgDays, note: t("stageTime.n", { n: s.n }) }))}
            />
          </CardContent>
        </Card>

        <Card className="xl:col-span-2" data-testid="revenue-card">
          <CardHeader><CardTitle className="text-base">{t("revenue.title")}</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {r.revenue.map((v) => (
              <div key={v.track} className="rounded-md border p-4" data-testid={`revenue-${v.track}`}>
                <p className="text-sm text-muted-foreground">{t(v.track === "A" ? "trackA" : "trackB")}</p>
                <p className="text-2xl font-semibold tabular-nums">{formatEur(v.netCents, locale)}</p>
                <p className="text-xs text-muted-foreground">
                  {t("revenue.detail", { gross: formatEur(v.grossCents, locale), refunds: formatEur(v.refundCents, locale), count: v.payments })}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
