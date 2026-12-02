import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { ChevronRight, FileText } from "lucide-react";
import { DocumentType } from "@prisma/client";
import { PageHeader, EmptyState } from "@/components/app/states";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusChip } from "@/components/app/status-chip";
import { Uploader } from "@/components/documents/uploader";
import { UploadTargetButton } from "@/components/documents/upload-target-button";
import { AutoRefresh } from "@/components/documents/auto-refresh";
import { docsSignature } from "@/server/documents/signature";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/session";
import { getStudentCase } from "@/server/cases/student-case";
import { getCaseDocuments, getMissingDocumentItems } from "@/server/documents/queries";
import { tr } from "@/lib/utils";

export default async function DocumentsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ type?: string; item?: string }>;
}) {
  const { locale } = await params;
  const sp = await searchParams;
  setRequestLocale(locale);
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in`);
  const c = await getStudentCase(user.id);
  const t = await getTranslations("documents");
  const format = await getFormatter();
  if (!c) return <EmptyState title={t("noCase")} />;

  const [docs, missing] = await Promise.all([getCaseDocuments(c.id), getMissingDocumentItems(c.id)]);
  const types = Object.values(DocumentType);
  const defaultType = sp.type && (types as string[]).includes(sp.type) ? sp.type : undefined;
  const itemId = sp.item && missing.some((m) => m.id === sp.item) ? sp.item : null;
  const checking = docs.some((d) => d.status === "AI_CHECKING" || d.status === "UPLOADED");

  return (
    <>
      <AutoRefresh active={checking} signature={docsSignature(docs)} />
      <PageHeader title={t("title")} description={t("subtitle")} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="flex flex-col gap-6">
          {missing.length > 0 && (
            <section aria-labelledby="missing" className="flex flex-col gap-3">
              <h2 id="missing" className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">{t("missingTitle", { count: missing.length })}</h2>
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {missing.map((m) => (
                  <li key={m.id} data-testid="missing-doc" data-type={m.requiredDocumentType}>
                    <Card className="h-full">
                      <CardContent className="flex h-full flex-col gap-3 p-4 sm:p-4">
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-medium">{tr(m.title, locale)}</p>
                          <StatusChip status={m.status === "BLOCKED" ? "RETURNED" : "MISSING"} />
                        </div>
                        {m.note && <p className="text-sm text-muted-foreground">{m.note}</p>}
                        <div className="mt-auto flex items-center justify-between gap-2">
                          {m.dueAt ? <span className="text-xs text-muted-foreground">{t("due", { date: format.dateTime(m.dueAt, { dateStyle: "medium" }) })}</span> : <span />}
                          <UploadTargetButton type={m.requiredDocumentType!} itemId={m.id} label={t("uploadThis")} />
                        </div>
                      </CardContent>
                    </Card>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="yours" className="flex flex-col gap-3">
            <h2 id="yours" className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">{t("yourDocuments")}</h2>
            {docs.length === 0 ? (
              <EmptyState icon={FileText} title={t("empty")} body={t("emptyBody")} />
            ) : (
              <Card>
                <ul className="divide-y" data-testid="document-list">
                  {docs.map((d) => (
                    <li key={d.id} data-testid="document-row" data-type={d.type} data-status={d.status}>
                      <Link href={`/app/documents/${d.id}`} className="flex items-center gap-3 p-4 hover:bg-muted/50 focus-visible:bg-muted/50">
                        <FileText className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                        <div className="min-w-0 flex-1">
                          <p className="font-medium">{t(`types.${d.type}`)}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {d.currentVersion?.fileName} · {format.dateTime(d.updatedAt, { dateStyle: "medium" })}
                          </p>
                        </div>
                        <StatusChip status={d.status} />
                        <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </section>
        </div>

        <aside id="upload" className="scroll-mt-20">
          <Card>
            <CardHeader>
              <CardTitle>{t("upload.title")}</CardTitle>
              <CardDescription>{t("upload.hint")}</CardDescription>
            </CardHeader>
            <CardContent>
              <Uploader key={`${defaultType}-${itemId}`} types={types} defaultType={defaultType} itemId={itemId} />
            </CardContent>
          </Card>
        </aside>
      </div>
    </>
  );
}
