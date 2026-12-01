import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { Inbox, Sparkles } from "lucide-react";
import { PageHeader, EmptyState } from "@/components/app/states";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { requireUser } from "@/lib/session";
import { can } from "@/lib/permissions";
import { listAssignableAgents, listOfficeCases, parseQueueFilter, QUEUE_SORTS } from "@/server/cases/office-cases";
import { listSavedViews } from "@/server/cases/manage";
import { riskBand } from "@/server/cases/risk";
import { TRACK_STAGES } from "@/lib/stages";
import { tr } from "@/lib/utils";
import { BulkAssign, QueueFilters, SavedViews, SelectAll } from "@/components/cases/queue-controls";

const MODES = ["HUMAN", "AI_ASSISTED", "AI_AUTONOMOUS"] as const;
const BAND = { red: "red", amber: "amber", green: "green", grey: "grey" } as const;

// TODO(mvp): live queue updates on realtime events (refreshes on navigation for now). See TODO.md.
export default async function CasesPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const user = await requireUser();
  const t = await getTranslations("cases");
  const ts = await getTranslations("stages");
  const tm = await getTranslations("chat.modeName");
  const format = await getFormatter();
  const now = new Date();
  const seesAll = can(user, "cases:all");
  const canAssign = can(user, "case:assign");

  const views = await listSavedViews(user.id);
  const active = sp.view ? views.find((v) => v.id === sp.view) : undefined;
  const filter = active ? active.query : parseQueueFilter(sp);
  const [cases, agents] = await Promise.all([listOfficeCases(user, filter, now), seesAll ? listAssignableAgents() : Promise.resolve([])]);
  const stages = [...new Set([...TRACK_STAGES.A, ...TRACK_STAGES.B])].map((s) => ({ value: s, label: ts(s) }));
  const agentOptions = agents.map((a) => ({ value: a.id, label: a.name }));
  const current = Object.fromEntries(Object.entries(filter).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]));
  const href = (q: Record<string, unknown>) => {
    const p = new URLSearchParams(Object.entries(q).map(([k, v]) => [k, String(v)]));
    return `/office/cases${p.size ? `?${p}` : ""}`;
  };

  return (
    <>
      <PageHeader title={t("title")} description={seesAll ? t("subtitleAll") : t("subtitle")} />
      <SavedViews views={views.map((v) => ({ id: v.id, name: v.name, href: `/office/cases?view=${v.id}` }))} current={current} activeId={active?.id} />
      {active ? (
        <p className="mb-4 text-sm text-muted-foreground">
          {t("queue.viewActive", { name: active.name })} <Link className="text-primary underline-offset-4 hover:underline" href={href(active.query)}>{t("queue.editFilters")}</Link>
        </p>
      ) : (
        <QueueFilters
          stages={stages}
          modes={MODES.map((m) => ({ value: m, label: tm(m) }))}
          agents={seesAll ? [{ value: "me", label: t("queue.me") }, { value: "none", label: t("unassigned") }, ...agentOptions] : null}
          sorts={QUEUE_SORTS.map((s) => ({ value: s, label: t(`queue.sorts.${s}`) }))}
        />
      )}
      {cases.length === 0 ? (
        <EmptyState icon={Inbox} title={t("empty")} />
      ) : (
        <form id="queue-bulk" className="flex flex-col gap-3">
          {canAssign && <BulkAssign formId="queue-bulk" agents={agentOptions} />}
          <Card>
            <Table>
              <THead>
                <TR>
                  {canAssign && <TH className="w-8"><SelectAll formId="queue-bulk" label={t("queue.selectAll")} /></TH>}
                  <TH>{t("cols.student")}</TH>
                  <TH>{t("cols.track")}</TH>
                  <TH>{t("cols.stage")}</TH>
                  <TH>{t("cols.deadline")}</TH>
                  <TH><abbr title={t("queue.riskHelp")} className="no-underline">{t("cols.risk")}</abbr></TH>
                  <TH>{t("cols.aiFlags")}</TH>
                  <TH>{t("cols.toReview")}</TH>
                  <TH>{t("cols.unread")}</TH>
                  <TH>{t("cols.mode")}</TH>
                  <TH>{t("cols.agent")}</TH>
                </TR>
              </THead>
              <TBody>
                {cases.map((c) => (
                  <TR key={c.id} data-testid="case-row" data-case={c.id} data-risk={c.risk ?? ""}>
                    {canAssign && (
                      <TD>
                        <input type="checkbox" name="caseId" value={c.id} className="size-4 accent-[var(--color-primary)]" aria-label={t("queue.selectCase", { name: c.student.name || c.student.email })} />
                      </TD>
                    )}
                    <TD>
                      <Link href={`/office/cases/${c.id}`} className="font-medium text-primary underline-offset-4 hover:underline">{c.student.name || c.student.email}</Link>
                      {c.isException && <Badge variant="red" className="ml-2">{t("exception")}</Badge>}
                      {c.escalated && <Badge variant="amber" className="ml-2">{t("escalated")}</Badge>}
                      <span className="block max-w-44 truncate text-xs text-muted-foreground">
                        {c.targetProgram ? `${tr(c.targetProgram.name, locale)} · ${c.targetProgram.university.name}` : c.targetErasmusPartner?.hostUniversityName ?? "—"}
                      </span>
                    </TD>
                    <TD>{c.track}</TD>
                    <TD className="whitespace-nowrap">{ts(c.stage)}</TD>
                    <TD className="whitespace-nowrap">
                      {c.nextDeadline ? (
                        <>
                          {format.dateTime(c.nextDeadline.dueAt, { dateStyle: "medium" })}
                          <span className="block max-w-44 truncate text-xs text-muted-foreground" title={tr(c.nextDeadline.title, locale)}>{tr(c.nextDeadline.title, locale)}</span>
                        </>
                      ) : (
                        "—"
                      )}
                    </TD>
                    <TD>
                      <Badge variant={BAND[riskBand(c.risk)]} data-testid="risk">{c.risk ?? "—"}</Badge>
                    </TD>
                    <TD>
                      {c.aiFlags > 0 ? (
                        <Badge variant="amber" data-testid="ai-flags"><Sparkles className="size-3" aria-hidden />{c.aiFlags}</Badge>
                      ) : (
                        "—"
                      )}
                    </TD>
                    <TD>{c._count.documents > 0 ? <Badge variant="amber" data-testid="review-count">{c._count.documents}</Badge> : "—"}</TD>
                    <TD>{c.unread > 0 ? <Badge variant="red" data-testid="unread">{c.unread}</Badge> : "—"}</TD>
                    <TD className="whitespace-nowrap text-xs">{tm(c.handlerMode)}</TD>
                    <TD className="whitespace-nowrap" data-testid="case-agent">{c.assignedAgent?.name ?? t("unassigned")}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </Card>
        </form>
      )}
    </>
  );
}
