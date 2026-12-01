import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { FormKind } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/app/states";
import { StatusChip } from "@/components/app/status-chip";
import { FormEditor } from "@/components/forms/form-editor";
import { SubmittedButton, PrintButton } from "@/components/forms/form-actions";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/session";
import { getStudentCase } from "@/server/cases/student-case";
import { ensureForms } from "@/server/forms/service";
import { formDef, type FormData } from "@/server/forms/definitions";
import { getConfigMap } from "@/server/config/values";
import { GUIDES } from "@/server/forms/guides";

export const dynamic = "force-dynamic";

export default async function FormPage({ params }: { params: Promise<{ locale: string; kind: string }> }) {
  const { locale, kind: slug } = await params;
  setRequestLocale(locale);
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in`);
  const kind = slug.toUpperCase() as FormKind;
  if (!(Object.values(FormKind) as string[]).includes(kind)) notFound();
  const c = await getStudentCase(user.id);
  if (!c) notFound();
  const form = (await ensureForms(c.id)).find((f) => f.kind === kind);
  if (!form) notFound();
  const t = await getTranslations("forms");
  const format = await getFormatter();
  const def = formDef(kind);
  const data = form.data as unknown as FormData;
  const locked = form.status !== "DRAFT" && form.status !== "RETURNED";
  const done = form.status === "APPROVED" || form.status === "SUBMITTED_BY_STUDENT";
  const cfg = kind === "RESIDENCE_PERMIT" ? await getConfigMap(["funds.monthly.under24", "funds.monthly.age24plus", "funds.rentThreshold"]) : {};
  const fundsSources = Object.values(cfg).map((r) => ({ key: r.key, value: Number(r.value), sourceUrl: r.sourceUrl, checkedAt: format.dateTime(r.lastCheckedAt, { dateStyle: "medium" }), verify: r.verify }));
  const guide = GUIDES[kind];

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2 w-fit print:hidden">
        <Link href="/app/applications"><ArrowLeft />{t("back")}</Link>
      </Button>
      <PageHeader title={t(`kinds.${kind}`)} description={<span className="flex flex-wrap items-center gap-2"><StatusChip status={form.status} />{t(`statusHint.${form.status}`)}</span>} />
      {form.status === "RETURNED" && form.returnNote && (
        <p className="mb-4 rounded-md border border-status-red bg-status-red-bg p-3 text-sm text-status-red" data-testid="form-return-note">
          {t("returnedNote")} {form.returnNote}
        </p>
      )}

      {done ? (
        <div className="flex flex-col gap-6">
          <Card data-testid="form-summary">
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle>{t("summary")}</CardTitle>
              <PrintButton label={t("print")} />
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
                {def.fields.map((f) => (
                  <div key={f.key} className="flex flex-col">
                    <dt className="text-xs text-muted-foreground">{t(`fields.${f.key}`)}</dt>
                    <dd className="text-sm whitespace-pre-wrap">{data.fields[f.key]?.value ? (f.options ? (t.has(`options.${data.fields[f.key]!.value}`) ? t(`options.${data.fields[f.key]!.value}`) : data.fields[f.key]!.value) : data.fields[f.key]!.value) : "—"}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>
          <Card className="print:hidden" data-testid="submission-guide">
            <CardHeader>
              <CardTitle>{t("guideTitle")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <ol className="list-decimal space-y-2 pl-5 text-sm">
                {guide.steps.map((s) => (
                  <li key={s}>{t(`guides.${kind}.${s}`)}</li>
                ))}
              </ol>
              <ul className="flex flex-col gap-1 text-sm">
                {guide.links.map((l) => (
                  <li key={l.url}>
                    <a href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                      {l.label}
                      <ExternalLink className="size-3" aria-hidden />
                    </a>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted-foreground">{t("selfSubmit")}</p>
              {form.status === "APPROVED" ? (
                <SubmittedButton formId={form.id} label={t("submitted")} confirmText={t("submittedConfirm")} />
              ) : (
                <p className="text-sm font-medium text-status-green" data-testid="form-submitted-at">
                  {t("submittedOn", { date: format.dateTime(form.submittedAt ?? form.updatedAt, { dateStyle: "medium" }) })}
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        <FormEditor formId={form.id} kind={kind} fields={def.fields} data={data} locked={locked} fundsSources={fundsSources} />
      )}
    </>
  );
}
