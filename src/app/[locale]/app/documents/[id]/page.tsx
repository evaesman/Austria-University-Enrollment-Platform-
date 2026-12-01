import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Download, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusChip } from "@/components/app/status-chip";
import { PageHeader } from "@/components/app/states";
import { Uploader } from "@/components/documents/uploader";
import { AutoRefresh } from "@/components/documents/auto-refresh";
import { docsSignature } from "@/server/documents/signature";
import { FindingsList } from "@/components/documents/findings-list";
import { DocumentPreview } from "@/components/documents/preview";
import { DeleteDocumentButton } from "@/components/documents/delete-button";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/session";
import { can } from "@/lib/permissions";
import { db } from "@/lib/db";
import type { Finding } from "@/server/documents/service";

export default async function DocumentDetailPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in`);
  const doc = await db.document.findUnique({
    where: { id },
    include: {
      case: { select: { studentId: true, assignedAgentId: true } },
      versions: { orderBy: { createdAt: "desc" }, include: { checks: { orderBy: { createdAt: "desc" } } } },
    },
  });
  if (!doc || doc.deletedAt || !can(user, "document:read", doc.case)) notFound();
  const t = await getTranslations("documents");
  const format = await getFormatter();
  const current = doc.versions.find((v) => v.id === doc.currentVersionId) ?? doc.versions[0];
  const ai = current?.checks.find((c) => c.source === "AI");
  const human = current?.checks.find((c) => c.source === "HUMAN");
  const checking = doc.status === "AI_CHECKING" || doc.status === "UPLOADED";
  const label = t(`types.${doc.type}`);
  const caseDocs = docsSignature(await db.document.findMany({ where: { caseId: doc.caseId, deletedAt: null }, select: { id: true, status: true } }));

  return (
    <>
      <AutoRefresh active={checking} signature={caseDocs} />
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2 w-fit">
        <Link href="/app/documents"><ArrowLeft />{t("detail.back")}</Link>
      </Button>
      <PageHeader title={label} description={current?.fileName} actions={<StatusChip status={doc.status} />} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="order-2 flex flex-col gap-4 lg:order-1">
          {current && <DocumentPreview versionId={current.id} mimeType={current.mimeType} title={label} />}
          {current && (
            <Button asChild variant="outline" size="sm" className="w-fit">
              <a href={`/api/documents/${current.id}/view?download=1`}><Download />{t("detail.download")}</a>
            </Button>
          )}
        </div>
        {/* On phones the check result and next steps come before the preview. */}
        <div className="order-1 flex flex-col gap-4 lg:order-2">
          <Card>
            <CardHeader><CardTitle className="text-base">{t("detail.checkTitle")}</CardTitle></CardHeader>
            <CardContent className="flex flex-col gap-3">
              {checking ? (
                <p className="flex items-center gap-2 text-sm text-muted-foreground" data-testid="ai-checking"><Loader2 className="size-4 animate-spin" />{t("detail.checking")}</p>
              ) : (
                <FindingsList findings={(ai?.findings as Finding[] | undefined) ?? []} emptyText={t("detail.noProblems")} />
              )}
              {human && (
                <div className="rounded-md border bg-muted/40 p-3 text-sm" data-testid="review-note">
                  <p className="font-medium">{human.result === "PASS" ? t("detail.approvedBy") : t("detail.returnedBy")}</p>
                  {doc.reviewNote && <p className="mt-1 whitespace-pre-line">{doc.reviewNote}</p>}
                </div>
              )}
              <p className="text-xs text-muted-foreground">{t("detail.disclaimer")}</p>
            </CardContent>
          </Card>

          {doc.status !== "APPROVED" && (
            <Card>
              <CardHeader><CardTitle className="text-base">{t("detail.replace")}</CardTitle></CardHeader>
              <CardContent><Uploader types={[doc.type]} fixedType={doc.type} /></CardContent>
            </Card>
          )}

          <Card>
            <CardHeader><CardTitle className="text-base">{t("detail.history")}</CardTitle></CardHeader>
            <CardContent>
              <ol className="flex flex-col gap-2 text-sm" data-testid="version-history">
                {doc.versions.map((v, i) => (
                  <li key={v.id} className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate">
                      {t("detail.version", { n: doc.versions.length - i })} · {format.dateTime(v.createdAt, { dateStyle: "medium", timeStyle: "short" })}
                    </span>
                    <a className="shrink-0 text-primary underline-offset-4 hover:underline" href={`/api/documents/${v.id}/view`} target="_blank" rel="noreferrer">{t("detail.open")}</a>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
          {doc.status !== "APPROVED" && <DeleteDocumentButton documentId={doc.id} />}
        </div>
      </div>
    </>
  );
}
