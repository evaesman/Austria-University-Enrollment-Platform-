import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { ArrowRight, CalendarClock, Check, CreditCard, FileText, ListChecks, MessageCircle, Star } from "lucide-react";
import { ensureOrder } from "@/server/payments/service";
import { PageHeader } from "@/components/app/states";
import { LiveCount } from "@/components/app/live-badges";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/session";
import { getStudentCase } from "@/server/cases/student-case";
import { getDashboardData } from "@/server/cases/dashboard";
import { TRACK_STAGES } from "@/lib/stages";
import { cn, formatEur, tr } from "@/lib/utils";

export default async function DashboardPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in`);
  const t = await getTranslations("dashboard");
  const tch = await getTranslations("choice");
  const ts = await getTranslations("stages");
  const tc = await getTranslations("chat");
  const tb = await getTranslations("billing");
  const format = await getFormatter();
  const c = await getStudentCase(user.id);
  const target = c?.track === "B" ? c?.targetErasmusPartner?.hostUniversityName : c?.targetProgram?.university.name;
  const header = (
    <PageHeader
      title={t("greeting", { name: user.name.split(" ")[0] || user.name })}
      description={
        c ? (
          <span data-testid="case-line">
            {t(c.track === "A" ? "trackA" : "trackB")}
            {target ? ` · ${target}` : ""}
            {c.package ? ` · ${tr(c.package.name, locale)}` : ""}
          </span>
        ) : (
          t("noCase")
        )
      }
    />
  );
  if (!c) return header;

  const [order, d] = await Promise.all([ensureOrder(c.id), getDashboardData(c.id, user.id)]);
  const unread = c.conversation?.unreadForStudent ?? 0;
  const due = order?.payments.find((p) => ["DUE", "PENDING", "FAILED"].includes(p.status));
  // Net amount paid: payments made (also those later refunded) plus refunds, which are negative.
  const paid = order?.payments.filter((p) => p.kind === "REFUND" || p.status === "PAID" || p.status === "REFUNDED").reduce((n, p) => n + p.amountCents, 0) ?? 0;
  const stages = TRACK_STAGES[c.track];
  const current = stages.indexOf(c.stage);
  const day = 86_400_000;

  return (
    <>
      {header}
      <div className="flex max-w-5xl flex-col gap-4">
        {/* Stage stepper */}
        <Card data-testid="dashboard-stepper">
          <CardContent className="p-4 sm:p-6">
            <ol className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-0" aria-label={t("stepper")}>
              {stages.map((s, i) => {
                const state = i < current ? "done" : i === current ? "current" : "todo";
                return (
                  <li key={s} className="flex items-center gap-3 sm:flex-1 sm:flex-col sm:gap-2 sm:text-center" aria-current={state === "current" ? "step" : undefined} data-state={state}>
                    <span className="flex items-center sm:w-full sm:self-stretch">
                      <span className={cn("hidden h-0.5 flex-1 sm:block", i === 0 ? "invisible" : i <= current ? "bg-primary" : "bg-border")} />
                      <span
                        className={cn(
                          "flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-sm font-semibold",
                          state === "done" && "border-primary bg-primary text-primary-foreground",
                          state === "current" && "border-primary bg-card text-primary",
                          state === "todo" && "border-border bg-card text-muted-foreground",
                        )}
                      >
                        {state === "done" ? <Check className="size-4" aria-hidden /> : i + 1}
                      </span>
                      <span className={cn("hidden h-0.5 flex-1 sm:block", i === stages.length - 1 ? "invisible" : i < current ? "bg-primary" : "bg-border")} />
                    </span>
                    <span className={cn("text-sm", state === "current" ? "font-semibold" : "text-muted-foreground")}>{ts(s)}</span>
                  </li>
                );
              })}
            </ol>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Next step */}
          <Card className="md:col-span-2" data-testid="dashboard-next-step">
            <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:p-6">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <ListChecks className="size-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{t("next.title")}</p>
                {d.next ? (
                  <>
                    <p className="font-medium" data-testid="next-step-title">{tr(d.next.item.title, locale)}</p>
                    <p className="text-sm text-muted-foreground">
                      {d.next.item.status === "BLOCKED"
                        ? t("next.blocked")
                        : d.next.item.dueAt
                          ? t(d.next.item.dueAt < new Date() ? "next.overdue" : "next.due", { date: format.dateTime(d.next.item.dueAt, { dateStyle: "medium" }) })
                          : t("next.noDate")}
                    </p>
                  </>
                ) : (
                  <p className="font-medium">{d.progress.total ? t("next.allDone") : t("next.none")}</p>
                )}
                {d.progress.total > 0 && <p className="mt-1 text-xs text-muted-foreground">{t("next.progress", d.progress)}</p>}
              </div>
              {d.next ? (
                <Button asChild data-testid="next-step-action" data-action={d.next.action.kind}>
                  <Link href={d.next.action.href}>{t(`next.actions.${d.next.action.kind}`)}<ArrowRight /></Link>
                </Button>
              ) : (
                <Button asChild variant="outline"><Link href="/app/checklist">{t("next.openChecklist")}</Link></Button>
              )}
            </CardContent>
          </Card>

          {/* Deadlines */}
          <Card data-testid="dashboard-deadlines">
            <CardHeader className="flex-row items-center justify-between gap-2 space-y-0">
              <CardTitle className="flex items-center gap-2 text-base"><CalendarClock className="size-4" aria-hidden />{t("deadlines.title")}</CardTitle>
              <Link href="/app/checklist" className="text-sm text-primary hover:underline">{t("seeAll")}</Link>
            </CardHeader>
            <CardContent className="pt-0">
              {d.deadlines.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("deadlines.none")}</p>
              ) : (
                <ul className="flex flex-col divide-y">
                  {d.deadlines.map((dl) => {
                    const aim = new Date(dl.dueAt.getTime() - dl.bufferDays * day);
                    return (
                      <li key={dl.id} className="flex flex-col py-2 first:pt-0 last:pb-0" data-testid="deadline">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="text-sm font-medium">{tr(dl.title, locale)}</span>
                          <span className="shrink-0 text-sm tabular-nums">{format.dateTime(dl.dueAt, { dateStyle: "medium" })}</span>
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {aim > new Date() ? t("deadlines.buffer", { date: format.dateTime(aim, { dateStyle: "medium" }), days: dl.bufferDays }) : t("deadlines.inBuffer")}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* Documents */}
          <Card data-testid="dashboard-documents">
            <CardHeader className="flex-row items-center justify-between gap-2 space-y-0">
              <CardTitle className="flex items-center gap-2 text-base"><FileText className="size-4" aria-hidden />{t("documents.title")}</CardTitle>
              <Link href="/app/documents" className="text-sm text-primary hover:underline">{t("seeAll")}</Link>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 pt-0 text-sm">
              {(
                [
                  ["approved", "green", d.documents.green],
                  ["inReview", "amber", d.documents.amber],
                  ["returned", "red", d.documents.red],
                  ["missing", "red", d.documents.missing],
                ] as const
              ).map(([key, color, n]) => (
                <p key={key} className="flex items-center gap-2" data-testid={`docs-${key}`}>
                  <span className={cn("size-2.5 rounded-full", color === "green" ? "bg-status-green" : color === "amber" ? "bg-status-amber" : "bg-status-red")} aria-hidden />
                  <span className="w-6 font-semibold tabular-nums">{n}</span>
                  <span className="text-muted-foreground">{t(`documents.${key}`)}</span>
                </p>
              ))}
            </CardContent>
          </Card>

          {/* Chat */}
          <Card data-testid="dashboard-chat-card">
            <CardContent className="flex items-start gap-4 p-4 sm:p-6">
              <span className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
                <MessageCircle className="size-5" aria-hidden />
                <LiveCount navKey="chat" initial={unread} className="absolute -top-1 -right-1 min-w-5 rounded-full bg-status-red px-1.5 text-center text-[11px] font-semibold text-white" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{tc("card.title")}</p>
                {d.lastMessage ? (
                  <p className="line-clamp-2 text-sm text-muted-foreground" data-testid="chat-preview">
                    <span className="font-medium text-foreground">
                      {d.lastMessage.senderType === "STUDENT" ? tc("you") : d.lastMessage.senderType === "AI" ? tc("assistantName") : d.lastMessage.sender?.name ?? ""}:
                    </span>{" "}
                    {d.lastMessage.body}
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">{c.assignedAgent ? tc("card.with", { name: c.assignedAgent.name }) : tc("card.unassigned")}</p>
                )}
              </div>
              <Button asChild size="sm" variant="outline">
                <Link href="/app/chat">{tc("card.open")}</Link>
              </Button>
            </CardContent>
          </Card>

          {/* Package */}
          {order && (
            <Card data-testid="dashboard-package-card">
              <CardContent className="flex items-center gap-4 p-4 sm:p-6">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
                  <CreditCard className="size-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{tr(order.package.name, locale)}</p>
                  <p className="text-sm text-muted-foreground">
                    {due ? tb("dashboardDue", { amount: formatEur(due.amountCents, locale) }) : tb("dashboardPaid", { paid: formatEur(paid, locale), total: formatEur(order.totalCents, locale) })}
                  </p>
                </div>
                <Button asChild size="sm" variant={due ? "default" : "outline"}>
                  <Link href="/app/billing">{due ? tb("payNow") : tb("open")}</Link>
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Shortlist */}
          <Card className="md:col-span-2" data-testid="dashboard-shortlist">
            <CardHeader className="flex-row items-center justify-between gap-2 space-y-0">
              <CardTitle className="flex items-center gap-2 text-base"><Star className="size-4" aria-hidden />{t("shortlist.title")}</CardTitle>
              <Link href="/app/choice" className="text-sm text-primary hover:underline">{t("shortlist.open")}</Link>
            </CardHeader>
            <CardContent className="pt-0">
              {d.shortlist.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("shortlist.empty")}</p>
              ) : (
                <ul className="grid gap-2 sm:grid-cols-3">
                  {d.shortlist.slice(0, 3).map((s) => {
                    const isTarget = (s.programId && s.programId === c.targetProgramId) || (s.erasmusPartnerId && s.erasmusPartnerId === c.targetErasmusPartnerId);
                    return (
                      <li key={s.id} className={cn("rounded-md border p-3 text-sm", isTarget && "border-primary")} data-testid="shortlist-item">
                        <p className="font-medium">{s.program ? tr(s.program.name, locale) : s.erasmusPartner?.hostUniversityName}</p>
                        <p className="text-xs text-muted-foreground">{s.program ? s.program.university.name : s.erasmusPartner ? tch(`countries.${s.erasmusPartner.country}`) : ""}</p>
                        {isTarget && <p className="mt-1 text-xs font-medium text-primary">{t("shortlist.target")}</p>}
                      </li>
                    );
                  })}
                </ul>
              )}
              {d.shortlist.length > 3 && <p className="mt-2 text-xs text-muted-foreground">{t("shortlist.more", { count: d.shortlist.length - 3 })}</p>}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
