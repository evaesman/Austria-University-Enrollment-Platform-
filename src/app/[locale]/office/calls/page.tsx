import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { CalendarClock } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/app/states";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { requireUser } from "@/lib/session";
import { upcomingCalls } from "@/server/booking/service";

/** Booked calls (public bookings and students' BOOK_CALL requests). */
export default async function CallsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser(["AGENT", "SENIOR_AGENT", "ADMIN"]);
  const t = await getTranslations("calls");
  const format = await getFormatter();
  const calls = await upcomingCalls(user);
  return (
    <>
      <PageHeader title={t("title")} description={t(user.role === "AGENT" ? "subtitleOwn" : "subtitleAll")} />
      {calls.length === 0 ? (
        <EmptyState icon={CalendarClock} title={t("empty")} />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <Table>
              <THead>
                <TR>
                  <TH>{t("when")}</TH>
                  <TH>{t("who")}</TH>
                  <TH>{t("about")}</TH>
                  {user.role !== "AGENT" && <TH>{t("agent")}</TH>}
                  <TH>{t("status")}</TH>
                </TR>
              </THead>
              <TBody>
                {calls.map((b) => (
                  <TR key={b.id} data-testid="call-row" data-status={b.status}>
                    <TD className="whitespace-nowrap">{format.dateTime(b.slot.startsAt, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Vienna" })}</TD>
                    <TD>
                      <span className="font-medium">{b.guestName ?? b.user?.name ?? "—"}</span>
                      <span className="block text-xs text-muted-foreground">{b.guestEmail ?? b.user?.email}</span>
                      {b.user?.cases[0] && <Link href={`/office/cases/${b.user.cases[0].id}`} className="text-xs text-primary hover:underline">{t("openCase")}</Link>}
                    </TD>
                    <TD className="max-w-sm">
                      <span className="flex flex-wrap gap-1">
                        {b.track && <Badge variant="grey">{t(`track${b.track}`)}</Badge>}
                        {b.citizenship && <Badge variant="grey">{b.citizenship}</Badge>}
                        <Badge variant="grey">{b.locale.toUpperCase()}</Badge>
                      </span>
                      {b.question && <span className="mt-1 line-clamp-3 block text-sm text-muted-foreground">{b.question}</span>}
                    </TD>
                    {user.role !== "AGENT" && <TD>{b.slot.agent.name}</TD>}
                    <TD>{b.status === "CONFIRMED" ? <Badge variant="green">{t("confirmed")}</Badge> : <Badge variant="grey">{t("cancelled")}</Badge>}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
        </Card>
      )}
    </>
  );
}
