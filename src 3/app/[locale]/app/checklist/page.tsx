import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { AlertTriangle, ExternalLink, MessageCircle, Upload, ListChecks } from "lucide-react";
import { PageHeader, EmptyState } from "@/components/app/states";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { StatusChip } from "@/components/app/status-chip";
import { Markdown } from "@/components/app/markdown";
import { DoneToggle } from "@/components/checklist/done-toggle";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/session";
import { getStudentCase } from "@/server/cases/student-case";
import { db } from "@/lib/db";
import { tr } from "@/lib/utils";

const CATEGORY_ORDER = ["DOCUMENT", "FORM", "EXAM", "PAYMENT", "APPOINTMENT", "ARRIVAL", "OTHER"] as const;

export default async function ChecklistPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in`);
  const c = await getStudentCase(user.id);
  const t = await getTranslations("checklist");
  const tc = await getTranslations("common");
  const format = await getFormatter();
  if (!c) return <EmptyState title={t("empty")} />;

  const [items, rules] = await Promise.all([
    db.checklistItem.findMany({ where: { caseId: c.id, deletedAt: null }, orderBy: [{ order: "asc" }, { createdAt: "asc" }] }),
    db.rule.findMany({ where: { status: "PUBLISHED" }, select: { key: true, verify: true, produces: true, lastCheckedAt: true } }),
  ]);
  const ruleMeta = new Map(rules.map((r) => [r.key, r]));
  const active = items.filter((i) => i.status !== "NOT_APPLICABLE");
  const done = active.filter((i) => i.status === "DONE").length;
  const pct = active.length ? Math.round((done / active.length) * 100) : 0;
  const notApplicable = items.filter((i) => i.status === "NOT_APPLICABLE");

  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      {items.length === 0 ? (
        <EmptyState icon={ListChecks} title={t("empty")} body={t("emptyBody")}>
          <Button asChild><Link href="/app/profile">{t("completeProfile")}</Link></Button>
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-8">
          <Card>
            <CardContent className="flex flex-col gap-2 p-4 sm:p-6">
              <div className="flex items-baseline justify-between">
                <p className="font-medium">{t("progress")}</p>
                <p className="text-2xl font-semibold" data-testid="checklist-progress">{pct}%</p>
              </div>
              <Progress value={pct} label={t("progress")} />
              <p className="text-xs text-muted-foreground">{t("progressDetail", { done, total: active.length })}</p>
            </CardContent>
          </Card>

          {CATEGORY_ORDER.map((cat) => {
            const group = active.filter((i) => i.category === cat);
            if (!group.length) return null;
            return (
              <section key={cat} aria-labelledby={`cat-${cat}`} className="flex flex-col gap-3">
                <h2 id={`cat-${cat}`} className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">{t(`category.${cat}`)}</h2>
                <ul className="flex flex-col gap-3">
                  {group.map((item) => {
                    const meta = item.ruleKey ? ruleMeta.get(item.ruleKey) : undefined;
                    const warning = (meta?.produces as { warning?: boolean } | undefined)?.warning;
                    const isDoc = item.category === "DOCUMENT" || !!item.requiredDocumentType;
                    return (
                      <li key={item.id} data-testid="checklist-item" data-rule={item.ruleKey ?? "custom"} id={`item-${item.id}`}>
                        <Card className={warning ? "border-status-amber/40" : undefined}>
                          <CardContent className="flex flex-col gap-3 p-4 sm:p-5">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <h3 className="flex items-center gap-2 font-medium">
                                {warning && <AlertTriangle className="size-4 text-status-amber" aria-label={t("warning")} />}
                                {tr(item.title, locale)}
                              </h3>
                              <StatusChip status={item.status} />
                            </div>
                            {item.dueAt && (
                              <p className="text-sm text-muted-foreground">
                                {t("dueBy", { date: format.dateTime(item.dueAt, { dateStyle: "medium" }) })}
                              </p>
                            )}
                            <Markdown>{tr(item.instructions, locale)}</Markdown>
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                              {item.sourceUrl && (
                                <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                                  <ExternalLink className="size-3" aria-hidden />{tc("source")}
                                </a>
                              )}
                              {meta && <span>{tc("lastChecked", { date: format.dateTime(meta.lastCheckedAt, { dateStyle: "medium" }) })}</span>}
                              {meta?.verify && <Badge variant="amber">{tc("verify")}</Badge>}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 border-t pt-3">
                              {isDoc ? (
                                item.status !== "DONE" && (
                                  <Button asChild size="sm">
                                    <Link href={`/app/documents?type=${item.requiredDocumentType ?? "OTHER"}&item=${item.id}`}>
                                      <Upload aria-hidden />{t("uploadHere")}
                                    </Link>
                                  </Button>
                                )
                              ) : (
                                <DoneToggle itemId={item.id} done={item.status === "DONE"} />
                              )}
                              <Button asChild size="sm" variant="ghost">
                                <Link href={`/app/chat?item=${item.id}`}>
                                  <MessageCircle aria-hidden />{t("askAbout")}
                                </Link>
                              </Button>
                              {isDoc && <span className="text-xs text-muted-foreground">{t("docItemHint")}</span>}
                            </div>
                          </CardContent>
                        </Card>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}

          {notApplicable.length > 0 && (
            <details className="rounded-lg border bg-card p-4">
              <summary className="cursor-pointer text-sm font-medium">{t("notApplicable", { count: notApplicable.length })}</summary>
              <ul className="mt-3 flex flex-col gap-2 text-sm">
                {notApplicable.map((i) => (
                  <li key={i.id} className="flex flex-col">
                    <span className="text-muted-foreground line-through">{tr(i.title, locale)}</span>
                    {i.note && (
                      <span className="text-xs text-muted-foreground">
                        {i.note.startsWith("auto:") ? t("naNote", { date: i.note.slice(5) }) : i.note}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </>
  );
}
