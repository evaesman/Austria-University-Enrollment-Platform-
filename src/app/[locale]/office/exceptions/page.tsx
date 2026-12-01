import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { ShieldCheck } from "lucide-react";
import { PageHeader, EmptyState } from "@/components/app/states";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { requireUser } from "@/lib/session";
import { listExceptions } from "@/server/cases/manage";
import { CloseException } from "@/components/cases/exception-controls";
import { HandBackButton } from "@/components/chat/hand-back-button";

export default async function ExceptionsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser(["SENIOR_AGENT", "ADMIN"]);
  const t = await getTranslations("exceptions");
  const tc = await getTranslations("cases");
  const ts = await getTranslations("stages");
  const tm = await getTranslations("chat.modeName");
  const format = await getFormatter();
  const now = new Date();
  const rows = await listExceptions(user);
  const reasonLabel = (r: string) => (t.has(`escalationReasons.${r}`) ? t(`escalationReasons.${r}`) : r);

  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      {rows.length === 0 ? (
        <EmptyState icon={ShieldCheck} title={t("empty")} />
      ) : (
        <Card>
          <Table>
            <THead>
              <TR>
                <TH>{tc("cols.student")}</TH>
                <TH>{t("cols.kind")}</TH>
                <TH>{t("cols.reason")}</TH>
                <TH>{t("cols.owner")}</TH>
                <TH>{t("cols.age")}</TH>
                <TH>{t("cols.actions")}</TH>
              </TR>
            </THead>
            <TBody>
              {rows.map((r) => (
                <TR key={r.id} data-testid="exception-row" data-case={r.id} data-kind={r.kind}>
                  <TD>
                    <Link href={`/office/cases/${r.id}?tab=${r.kind === "EXCEPTION" ? "overview" : "chat"}`} className="font-medium text-primary underline-offset-4 hover:underline">
                      {r.student.name || r.student.email}
                    </Link>
                    <span className="block text-xs text-muted-foreground">
                      {tc("trackLabel", { track: r.track })} · {ts(r.stage)} · {tm(r.handlerMode)}
                    </span>
                  </TD>
                  <TD>
                    {r.kind === "EXCEPTION" ? <Badge variant="red">{t("kinds.EXCEPTION")}</Badge> : <Badge variant="amber">{t("kinds.ESCALATION")}</Badge>}
                    {r.kind === "EXCEPTION" && r.escalated && <Badge variant="amber" className="ml-1">{t("kinds.ESCALATION")}</Badge>}
                  </TD>
                  <TD className="max-w-80">
                    {r.reason && <p className="line-clamp-3 text-sm">{r.reason}</p>}
                    {r.escalationReason && <p className="text-xs text-muted-foreground">{t("chatReason", { reason: reasonLabel(r.escalationReason) })}</p>}
                  </TD>
                  <TD className="whitespace-nowrap">{r.owner?.name ?? tc("unassigned")}</TD>
                  <TD className="whitespace-nowrap" title={format.dateTime(r.since, { dateStyle: "medium", timeStyle: "short" })}>
                    {format.relativeTime(r.since, now)}
                  </TD>
                  <TD>
                    {r.kind === "EXCEPTION" ? (
                      <CloseException caseId={r.id} canReturn={r.handlerMode !== "HUMAN"} />
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        <Button asChild size="sm" variant="outline">
                          <Link href={`/office/cases/${r.id}?tab=chat`}>{t("openChat")}</Link>
                        </Button>
                        {r.handlerMode !== "HUMAN" && r.conversationId && <HandBackButton conversationId={r.conversationId!} />}
                      </div>
                    )}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      )}
    </>
  );
}
