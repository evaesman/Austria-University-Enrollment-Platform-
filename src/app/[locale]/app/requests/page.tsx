import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { LifeBuoy } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader, EmptyState } from "@/components/app/states";
import { StatusChip } from "@/components/app/status-chip";
import { NewRequestForm } from "@/components/requests/new-request";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/session";
import { db } from "@/lib/db";
import { getStudentCase } from "@/server/cases/student-case";
import { vaultDocsForCase } from "@/server/chat/vault";
import { freeSlots } from "@/server/requests/service";

export const dynamic = "force-dynamic";

export default async function RequestsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in`);
  const t = await getTranslations("requests");
  const format = await getFormatter();
  const c = await getStudentCase(user.id);
  if (!c) return <EmptyState title={t("title")} body={t("noCase")} />;
  const [tickets, vaultDocs, slots] = await Promise.all([
    db.requestTicket.findMany({ where: { caseId: c.id, deletedAt: null }, orderBy: { updatedAt: "desc" } }),
    vaultDocsForCase(c.id),
    freeSlots(c.assignedAgentId),
  ]);
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_24rem]">
        <section aria-labelledby="req-list">
          <h2 id="req-list" className="sr-only">{t("list")}</h2>
          {tickets.length === 0 ? (
            <EmptyState icon={LifeBuoy} title={t("empty")} body={t("emptyHint")} />
          ) : (
            <Card>
              <ul className="divide-y" data-testid="request-list">
                {tickets.map((r) => (
                  <li key={r.id}>
                    <Link href={`/app/requests/${r.id}`} className="flex flex-col gap-1 p-4 hover:bg-muted sm:flex-row sm:items-center sm:justify-between" data-testid="request-row" data-type={r.type}>
                      <span className="min-w-0">
                        <span className="block font-medium">{t(`types.${r.type}`)}</span>
                        <span className="block truncate text-sm text-muted-foreground">{r.body.replace(/^\[call:[^\]]+\]/, "").trim() || "—"}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-3 text-xs text-muted-foreground">
                        {format.dateTime(r.updatedAt, { dateStyle: "medium" })}
                        <StatusChip status={r.status} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </section>
        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-base">{t("new")}</CardTitle>
          </CardHeader>
          <CardContent>
            <NewRequestForm vaultDocs={vaultDocs} slots={slots.map((s) => ({ id: s.id, startsAt: s.startsAt.toISOString(), agentName: s.agent.name }))} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
