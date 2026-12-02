import { getTranslations, setRequestLocale } from "next-intl/server";
import { Bot, Sparkles, UserRound } from "lucide-react";
import { Card } from "@/components/ui/card";
import { PageHeader, EmptyState } from "@/components/app/states";
import { InboxLive } from "@/components/chat/inbox-live";
import { Link } from "@/i18n/navigation";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import { listInbox } from "@/server/chat/queries";
import { slaHours } from "@/server/chat/service";

export const dynamic = "force-dynamic";

const MODE_ICON = { HUMAN: UserRound, AI_ASSISTED: Sparkles, AI_AUTONOMOUS: Bot } as const;

export default async function ChatInboxPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser(["AGENT", "SENIOR_AGENT", "ADMIN"]);
  const t = await getTranslations("chat");
  const [rows, sla] = await Promise.all([listInbox(user), slaHours()]);
  const now = Date.now();

  return (
    <>
      <PageHeader title={t("inbox.title")} description={t("inbox.description", { hours: sla })} />
      <InboxLive />
      {rows.length === 0 ? (
        <EmptyState title={t("inbox.empty")} />
      ) : (
        <Card>
          <ul className="divide-y" data-testid="chat-inbox">
            {rows.map((r) => {
              const waitingH = r.waitingSince ? (now - r.waitingSince.getTime()) / 3_600_000 : null;
              const overdue = waitingH !== null && waitingH >= sla;
              const last = r.messages[0];
              const lastSystem = last?.senderType === "SYSTEM";
              const Icon = MODE_ICON[r.case.handlerMode];
              return (
                <li key={r.id}>
                  <Link
                    href={`/office/cases/${r.case.id}?tab=chat`}
                    className="flex flex-col gap-1 p-4 hover:bg-muted sm:flex-row sm:items-center sm:gap-4"
                    data-testid="inbox-row"
                    data-case={r.case.id}
                    data-escalated={r.escalated || undefined}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 font-medium">
                        {r.case.student.name || r.case.student.email}
                        <Icon className="size-4 text-muted-foreground" aria-label={t(`modeName.${r.case.handlerMode}`)} />
                        {r.escalated && <span className="rounded-full bg-status-red-bg px-2 py-0.5 text-xs font-medium text-status-red">{t("inbox.escalated")}</span>}
                        {r.unreadForAgent > 0 && (
                          <span className="rounded-full bg-status-red px-1.5 text-[11px] font-semibold text-white" data-testid="inbox-unread">
                            {t("inbox.unread", { count: r.unreadForAgent })}
                          </span>
                        )}
                      </p>
                      <p className="truncate text-sm text-muted-foreground">
                        {last ? (lastSystem ? t("inbox.systemUpdate") : `${last.senderType === "STUDENT" ? "" : `${t(`inbox.from.${last.senderType}`)}: `}${last.body}`) : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3 text-xs text-muted-foreground">
                      {r.case.assignedAgent && <span>{r.case.assignedAgent.name}</span>}
                      {waitingH !== null && (
                        <span className={cn("rounded-full px-2 py-0.5 font-medium", overdue ? "bg-status-red-bg text-status-red" : "bg-status-amber-bg text-status-amber")} data-testid="sla-timer">
                          {overdue ? t("inbox.overdue", { hours: Math.floor(waitingH) }) : t("inbox.waiting", { time: waitingH < 1 ? t("inbox.minutes", { n: Math.max(1, Math.round(waitingH * 60)) }) : t("inbox.hours", { n: Math.floor(waitingH) }) })}
                        </span>
                      )}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </>
  );
}
