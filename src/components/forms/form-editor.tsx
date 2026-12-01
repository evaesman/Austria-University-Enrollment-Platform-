"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Calculator, ExternalLink, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { FieldDef, FormData } from "@/server/forms/definitions";
import { saveFormAction, submitFormAction } from "@/server/forms/actions";

type FundsSource = { key: string; value: number; sourceUrl: string | null; checkedAt: string; verify: boolean };

export function FormEditor({
  formId,
  kind,
  fields,
  data: initial,
  locked,
  fundsSources,
}: {
  formId: string;
  kind: string;
  fields: FieldDef[];
  data: FormData;
  locked: boolean;
  fundsSources: FundsSource[];
}) {
  const t = useTranslations("forms");
  const router = useRouter();
  const [data, setData] = React.useState(initial);
  const [values, setValues] = React.useState<Record<string, string>>(() => Object.fromEntries(fields.map((f) => [f.key, initial.fields[f.key]?.value ?? ""])));
  const [busy, setBusy] = React.useState<"save" | "submit" | null>(null);
  const [missing, setMissing] = React.useState<string[]>([]);
  const editable = fields.filter((f) => !f.computed);

  const save = async () => {
    setBusy("save");
    const r = await saveFormAction(formId, values);
    setBusy(null);
    if (!r.ok) return toast.error(t(`errors.${r.error === "locked" ? "locked" : "failed"}`));
    setData(r.data);
    toast.success(t("saved"));
  };
  const submit = async () => {
    setBusy("submit");
    const r = await submitFormAction(formId, values);
    setBusy(null);
    if (!r.ok) {
      if (r.error === "missing") {
        setMissing(r.missing ?? []);
        toast.error(t("errors.missing"));
        document.getElementById(`f-${r.missing?.[0]}`)?.focus();
      } else toast.error(t(`errors.${r.error === "locked" ? "locked" : "failed"}`));
      return;
    }
    toast.success(t("sentForReview"));
    router.refresh();
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_20rem]">
      <Card>
        <CardContent className="p-4 sm:p-6">
          <p className="mb-4 flex items-start gap-2 rounded-md bg-accent/60 p-3 text-sm">
            <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
            {t("prefillHint")}
          </p>
          <form
            className="grid grid-cols-1 gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
            data-testid="form-editor"
            data-kind={kind}
          >
            {editable.map((f) => {
              const fv = data.fields[f.key];
              const isMissing = missing.includes(f.key) && !values[f.key]?.trim();
              const prefilled = fv?.prefilled && fv.value === values[f.key];
              const id = `f-${f.key}`;
              const common = {
                id,
                name: f.key,
                value: values[f.key] ?? "",
                disabled: locked,
                "aria-invalid": isMissing || undefined,
                "data-prefilled": prefilled || undefined,
                className: cn(prefilled && "border-primary/50 bg-accent/30"),
                onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setValues((v) => ({ ...v, [f.key]: e.target.value })),
              };
              return (
                <div key={f.key} className={cn("flex flex-col gap-1.5", f.type === "textarea" && "sm:col-span-2")}>
                  <Label htmlFor={id}>
                    {t(`fields.${f.key}`)}
                    {f.required && <span className="text-status-red"> *</span>}
                  </Label>
                  {f.type === "textarea" ? (
                    <Textarea {...common} rows={3} />
                  ) : f.type === "select" ? (
                    <NativeSelect {...common}>
                      <option value="">{t("choose")}</option>
                      {f.options!.map((o) => (
                        <option key={o} value={o}>{t.has(`options.${o}`) ? t(`options.${o}`) : o}</option>
                      ))}
                    </NativeSelect>
                  ) : (
                    <Input {...common} type={f.type} inputMode={f.type === "number" ? "decimal" : undefined} step={f.type === "number" ? "0.01" : undefined} />
                  )}
                  {prefilled && <span className="text-xs text-primary">{t("prefilledCheck", { source: t.has(`sources.${fv!.source?.split(/[.:]/)[0]}`) ? t(`sources.${fv!.source?.split(/[.:]/)[0]}`) : (fv!.source ?? "") })}</span>}
                  {isMissing && <span className="text-xs text-status-red">{t("required")}</span>}
                </div>
              );
            })}
            {!locked && (
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <Button type="button" variant="outline" disabled={!!busy} onClick={save} data-testid="form-save">
                  {busy === "save" && <Loader2 className="animate-spin" />}
                  {t("saveDraft")}
                </Button>
                <Button type="submit" disabled={!!busy} data-testid="form-submit">
                  {busy === "submit" && <Loader2 className="animate-spin" />}
                  {t("sendForReview")}
                </Button>
              </div>
            )}
          </form>
        </CardContent>
      </Card>
      {kind === "RESIDENCE_PERMIT" && <FundsPanel data={data} sources={fundsSources} />}
    </div>
  );
}

function FundsPanel({ data, sources }: { data: FormData; sources: FundsSource[] }) {
  const t = useTranslations("forms");
  const required = data.fields.requiredFunds?.value;
  const available = Number(data.fields.availableFunds?.value || NaN);
  const enough = required && Number.isFinite(available) ? available >= Number(required) : null;
  const eur = (n: number) => new Intl.NumberFormat(undefined, { style: "currency", currency: "EUR" }).format(n);
  return (
    <Card className="h-fit" data-testid="funds-calculator">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Calculator className="size-4 text-primary" aria-hidden />
          {t("funds.title")}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <p className="text-muted-foreground">{t("funds.explain")}</p>
        <p className="text-2xl font-semibold" data-testid="funds-required">{required ? eur(Number(required)) : "—"}</p>
        {enough !== null && <p className={enough ? "text-status-green" : "text-status-red"}>{enough ? t("funds.enough") : t("funds.notEnough")}</p>}
        <p className="text-xs text-muted-foreground">{t("funds.updates")}</p>
        <ul className="flex flex-col gap-1.5 border-t pt-3 text-xs text-muted-foreground">
          {sources.map((s) => (
            <li key={s.key}>
              {t(`funds.keys.${s.key.replace(/\./g, "_")}`)}: <span className="font-medium text-foreground">{eur(s.value)}</span>
              {s.verify && <span className="ml-1 rounded bg-status-amber-bg px-1 text-status-amber">{t("funds.verify")}</span>}
              <br />
              {s.sourceUrl && (
                <a href={s.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                  {new URL(s.sourceUrl).hostname}
                  <ExternalLink className="size-3" aria-hidden />
                </a>
              )}{" "}
              · {t("funds.checked", { date: s.checkedAt })}
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">{t("funds.disclaimer")}</p>
      </CardContent>
    </Card>
  );
}
