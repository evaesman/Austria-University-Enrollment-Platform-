import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { FileSignature } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PageHeader, EmptyState } from "@/components/app/states";
import { StatusChip } from "@/components/app/status-chip";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/session";
import { db } from "@/lib/db";
import { getStudentCase } from "@/server/cases/student-case";
import { ensureForms } from "@/server/forms/service";
import { formDef } from "@/server/forms/definitions";

export const dynamic = "force-dynamic";

export default async function ApplicationsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in`);
  const t = await getTranslations("forms");
  const tn = await getTranslations("app.nav");
  const format = await getFormatter();
  const c = await getStudentCase(user.id);
  const title = c?.track === "B" ? tn("applicationsB") : tn("applicationsA");
  if (!c) return <EmptyState title={title} body={t("noCase")} />;
  const forms = await ensureForms(c.id);
  const items = await db.checklistItem.findMany({ where: { caseId: c.id, deletedAt: null, ruleKey: { not: null } }, select: { ruleKey: true, dueAt: true } });

  return (
    <>
      <PageHeader title={title} description={t("intro")} />
      {forms.length === 0 ? (
        <EmptyState icon={FileSignature} title={t("none")} body={t("noneHint")} />
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2" data-testid="form-cards">
          {forms.map((f) => {
            const due = items.find((i) => formDef(f.kind).ruleKeys.includes(i.ruleKey!) && i.dueAt)?.dueAt;
            return (
              <li key={f.id}>
                <Card className="h-full" data-testid="form-card" data-kind={f.kind} data-status={f.status}>
                  <CardContent className="flex h-full flex-col gap-3 p-5 sm:p-5">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-semibold">{t(`kinds.${f.kind}`)}</h2>
                      <StatusChip status={f.status} />
                    </div>
                    <p className="flex-1 text-sm text-muted-foreground">{t(`kindHints.${f.kind}`)}</p>
                    {due && <p className="text-xs text-muted-foreground">{t("dueBy", { date: format.dateTime(due, { dateStyle: "medium" }) })}</p>}
                    {f.status === "RETURNED" && f.returnNote && <p className="rounded-md bg-status-red-bg p-2 text-sm text-status-red">{f.returnNote}</p>}
                    <Button asChild variant={f.status === "APPROVED" ? "default" : "outline"} className="w-fit">
                      <Link href={`/app/applications/${f.kind.toLowerCase()}`}>{t(`open.${f.status}`)}</Link>
                    </Button>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
