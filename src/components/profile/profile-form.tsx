"use client";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Check } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input, NativeSelect } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { profileSchema, LANGUAGE_LEVELS, EDUCATION_LEVELS, COUNTRIES, RULE_FIELDS, type ProfileInput } from "@/lib/schemas/profile";
import { previewProfileChange, saveProfile } from "@/server/profile/actions";
import { cn } from "@/lib/utils";

type Option = { id: string; label: string; group?: string };
type Diff = { added: string[]; removed: string[]; changed: string[] };

export function ProfileForm({
  mode,
  track,
  defaults,
  programs,
  partners,
  universities,
  semesters,
  telegramEnabled,
}: {
  mode: "wizard" | "edit";
  track: "A" | "B";
  defaults: Partial<ProfileInput>;
  programs: Option[];
  partners: Option[];
  universities: Option[];
  semesters: Option[];
  telegramEnabled: boolean;
}) {
  const t = useTranslations("profile");
  const tc = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [pending, start] = useTransition();
  const [preview, setPreview] = useState<{ diff: Diff; summary: { added: number; removed: number; changed: number }; data: ProfileInput } | null>(null);

  const form = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      protectionStatus: "NONE",
      yearsOfUniversityStudy: 0,
      germanLevel: "NONE",
      englishLevel: "NONE",
      preferredChannel: "EMAIL",
      ...defaults,
    } as ProfileInput,
    mode: "onTouched",
  });
  const { register, formState, watch, trigger, handleSubmit } = form;
  const errors = formState.errors;
  const citizenship = watch("citizenship");
  const err = (k: keyof ProfileInput) => (errors[k] ? t("fieldError") : undefined);

  const STEPS: { key: string; fields: (keyof ProfileInput)[] }[] = [
    { key: "stepAbout", fields: ["citizenship", "passportName", "dateOfBirth", "protectionStatus", "currentCountry"] },
    { key: "stepEducation", fields: track === "B" ? ["educationLevel", "yearsOfUniversityStudy", "homeUniversityId", "programAtHome", "ectsCompleted"] : ["educationLevel", "yearsOfUniversityStudy"] },
    { key: "stepLanguages", fields: ["germanLevel", "englishLevel", "budgetMonthlyEur"] },
    { key: "stepTarget", fields: track === "A" ? ["targetProgramId", "targetSemester"] : ["targetErasmusPartnerId", "targetSemester"] },
    { key: "stepNotifications", fields: ["preferredChannel"] },
  ];

  const finish = (data: ProfileInput, completeOnboarding: boolean) =>
    start(async () => {
      const res = await saveProfile(data, { completeOnboarding });
      if (!res.ok) {
        toast.error(t("saveFailed"));
        return;
      }
      setPreview(null);
      const s = res.summary;
      toast.success(s && !s.isEmpty ? t("savedWithDiff", { added: s.added, removed: s.removed }) : tc("saved"));
      if (completeOnboarding) router.push("/app/checklist");
      else router.refresh();
    });

  const onSubmit = handleSubmit((data) => {
    if (mode === "wizard") return finish(data, true);
    const changedRuleField = RULE_FIELDS.some((k) => JSON.stringify(data[k] ?? null) !== JSON.stringify(defaults[k] ?? null));
    if (!changedRuleField) return finish(data, false);
    start(async () => {
      const res = await previewProfileChange(data, locale);
      if (res.ok && res.summary && !res.summary.isEmpty && res.diff) setPreview({ diff: res.diff, summary: res.summary, data });
      else finish(data, false);
    });
  });

  const sections = [
    // 0. About you
    <div key="about" className="grid gap-4 sm:grid-cols-2">
      <fieldset className="flex flex-col gap-2 sm:col-span-2">
        <legend className="mb-2 text-sm font-medium">{t("citizenship")}</legend>
        <div className="flex gap-2">
          {(["RU", "UA"] as const).map((c) => (
            <label key={c} className={cn("flex min-h-11 flex-1 cursor-pointer items-center gap-2 rounded-md border px-3", citizenship === c && "border-primary bg-accent")}>
              <input type="radio" value={c} {...register("citizenship")} data-testid={`citizenship-${c}`} />
              {t(`country.${c}`)}
            </label>
          ))}
        </div>
        {errors.citizenship && <p className="text-xs text-destructive">{t("fieldError")}</p>}
      </fieldset>
      <FormField id="passportName" label={t("passportName")} hint={t("passportNameHint")} error={err("passportName")} className="sm:col-span-2">
        <Input autoComplete="off" spellCheck={false} placeholder="IVANOVA OLGA" className="uppercase" {...register("passportName")} />
      </FormField>
      <FormField id="dateOfBirth" label={t("dateOfBirth")} error={err("dateOfBirth")}>
        <Input type="date" {...register("dateOfBirth")} />
      </FormField>
      <FormField id="currentCountry" label={t("currentCountry")} error={err("currentCountry")}>
        <NativeSelect {...register("currentCountry")}>
          <option value="">{t("choose")}</option>
          {COUNTRIES.map((c) => (
            <option key={c} value={c}>{t(`country.${c}`)}</option>
          ))}
        </NativeSelect>
      </FormField>
      {citizenship === "UA" && (
        <FormField id="protectionStatus" label={t("protectionStatus")} hint={t("protectionHint")} className="sm:col-span-2">
          <NativeSelect {...register("protectionStatus")}>
            {(["NONE", "UA_DISPLACED_BLUE_CARD", "OTHER"] as const).map((s) => (
              <option key={s} value={s}>{t(`protection.${s}`)}</option>
            ))}
          </NativeSelect>
        </FormField>
      )}
    </div>,
    // 1. Education
    <div key="edu" className="grid gap-4 sm:grid-cols-2">
      <FormField id="educationLevel" label={t("educationLevel")} error={err("educationLevel")}>
        <NativeSelect {...register("educationLevel")}>
          <option value="">{t("choose")}</option>
          {EDUCATION_LEVELS.map((l) => (
            <option key={l} value={l}>{t(`education.${l}`)}</option>
          ))}
        </NativeSelect>
      </FormField>
      <FormField id="yearsOfUniversityStudy" label={t("yearsOfUniversityStudy")} hint={t("yearsHint")} error={err("yearsOfUniversityStudy")}>
        <Input type="number" min={0} max={10} inputMode="numeric" {...register("yearsOfUniversityStudy")} />
      </FormField>
      {track === "B" && (
        <>
          <FormField id="homeUniversityId" label={t("homeUniversity")} error={err("homeUniversityId")}>
            <NativeSelect {...register("homeUniversityId")}>
              <option value="">{t("choose")}</option>
              {universities.map((u) => (
                <option key={u.id} value={u.id}>{u.label}</option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField id="programAtHome" label={t("programAtHome")}>
            <Input {...register("programAtHome")} />
          </FormField>
          <FormField id="ectsCompleted" label={t("ectsCompleted")} error={err("ectsCompleted")}>
            <Input type="number" min={0} inputMode="numeric" {...register("ectsCompleted")} />
          </FormField>
        </>
      )}
    </div>,
    // 2. Languages & budget
    <div key="lang" className="grid gap-4 sm:grid-cols-3">
      {(["germanLevel", "englishLevel"] as const).map((k) => (
        <FormField key={k} id={k} label={t(k)} error={err(k)}>
          <NativeSelect {...register(k)}>
            {LANGUAGE_LEVELS.map((l) => (
              <option key={l} value={l}>{l === "NONE" ? t("levelNone") : l}</option>
            ))}
          </NativeSelect>
        </FormField>
      ))}
      <FormField id="budgetMonthlyEur" label={t("budget")} hint={t("budgetHint")} error={err("budgetMonthlyEur")}>
        <Input type="number" min={0} inputMode="numeric" {...register("budgetMonthlyEur")} />
      </FormField>
    </div>,
    // 3. Target
    <div key="target" className="grid gap-4 sm:grid-cols-2">
      {track === "A" ? (
        <FormField id="targetProgramId" label={t("targetProgram")} hint={t("targetProgramHint")} className="sm:col-span-2">
          <NativeSelect {...register("targetProgramId")}>
            <option value="">{t("notDecided")}</option>
            {Object.entries(groupBy(programs)).map(([g, opts]) => (
              <optgroup key={g} label={g}>
                {opts.map((o) => (
                  <option key={o.id} value={o.id}>{o.label}</option>
                ))}
              </optgroup>
            ))}
          </NativeSelect>
        </FormField>
      ) : (
        <FormField id="targetErasmusPartnerId" label={t("targetPartner")} className="sm:col-span-2">
          <NativeSelect {...register("targetErasmusPartnerId")}>
            <option value="">{t("notDecided")}</option>
            {partners.map((o) => (
              <option key={o.id} value={o.id}>{o.label}</option>
            ))}
          </NativeSelect>
        </FormField>
      )}
      <FormField id="targetSemester" label={t("targetSemester")} error={err("targetSemester")}>
        <NativeSelect {...register("targetSemester")}>
          {semesters.map((s) => (
            <option key={s.id} value={s.id}>{s.label}</option>
          ))}
        </NativeSelect>
      </FormField>
    </div>,
    // 4. Notifications
    <fieldset key="notify" className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">{t("preferredChannel")}</legend>
      {(["EMAIL", "TELEGRAM"] as const).map((ch) => (
        <label key={ch} className={cn("flex min-h-11 items-center gap-2 rounded-md border px-3", ch === "TELEGRAM" && !telegramEnabled && "opacity-50")}>
          <input type="radio" value={ch} disabled={ch === "TELEGRAM" && !telegramEnabled} {...register("preferredChannel")} />
          {t(`channel.${ch}`)}
          {ch === "TELEGRAM" && !telegramEnabled && <span className="text-xs text-muted-foreground">({t("telegramOff")})</span>}
        </label>
      ))}
    </fieldset>,
  ];

  const diffDialog = (
    <Dialog open={!!preview} onOpenChange={(o) => !o && setPreview(null)}>
      <DialogContent closeLabel={tc("close")}>
        <DialogHeader>
          <DialogTitle>{t("diffTitle")}</DialogTitle>
          <DialogDescription data-testid="diff-summary">
            {t("diffSummary", { added: preview?.summary.added ?? 0, removed: preview?.summary.removed ?? 0, changed: preview?.summary.changed ?? 0 })}
          </DialogDescription>
        </DialogHeader>
        {preview && (
          <div className="flex max-h-72 flex-col gap-3 overflow-y-auto text-sm">
            {preview.diff.added.length > 0 && <DiffList title={t("diffAdded")} items={preview.diff.added} tone="text-status-green" sign="+" />}
            {preview.diff.removed.length > 0 && <DiffList title={t("diffRemoved")} items={preview.diff.removed} tone="text-status-red" sign="−" />}
            {preview.diff.changed.length > 0 && <DiffList title={t("diffChanged")} items={preview.diff.changed} tone="text-status-amber" sign="~" />}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => setPreview(null)}>{tc("cancel")}</Button>
          <Button onClick={() => preview && finish(preview.data, false)} disabled={pending} data-testid="diff-apply">{t("applyChanges")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  if (mode === "edit") {
    return (
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        {sections.map((s, i) => (
          <Card key={STEPS[i]!.key}>
            <CardHeader>
              <CardTitle>{t(STEPS[i]!.key)}</CardTitle>
            </CardHeader>
            <CardContent>{s}</CardContent>
          </Card>
        ))}
        <div className="flex justify-end">
          <Button type="submit" disabled={pending} data-testid="profile-save">{pending ? tc("loading") : tc("save")}</Button>
        </div>
        {diffDialog}
      </form>
    );
  }

  const last = step === STEPS.length - 1;
  return (
    <Card>
      <CardHeader>
        <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
          <span>{t("stepOf", { step: step + 1, total: STEPS.length })}</span>
        </div>
        <Progress value={((step + 1) / STEPS.length) * 100} label={t("stepOf", { step: step + 1, total: STEPS.length })} />
        <ol className="mt-3 hidden gap-2 text-xs sm:flex" aria-label={t("wizardSteps")}>
          {STEPS.map((s, i) => (
            <li key={s.key} className={cn("flex items-center gap-1", i === step ? "font-medium text-foreground" : "text-muted-foreground")} aria-current={i === step ? "step" : undefined}>
              {i < step ? <Check className="size-3 text-status-green" aria-hidden /> : <span>{i + 1}.</span>}
              {t(s.key)}
            </li>
          ))}
        </ol>
        <CardTitle className="mt-4 text-lg" id="wizard-step-title">{t(STEPS[step]!.key)}</CardTitle>
        <CardDescription>{t(`${STEPS[step]!.key}Hint`)}</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (last) void onSubmit();
          }}
          className="flex flex-col gap-6"
          noValidate
          aria-labelledby="wizard-step-title"
        >
          {sections[step]}
          <div className="flex justify-between gap-2">
            <Button type="button" variant="outline" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
              {tc("back")}
            </Button>
            {last ? (
              <Button key="finish" type="submit" disabled={pending} data-testid="wizard-finish">{pending ? tc("loading") : t("finish")}</Button>
            ) : (
              <Button
                key="next"
                type="button"
                data-testid="wizard-next"
                onClick={async () => {
                  if (await trigger(STEPS[step]!.fields)) setStep((s) => s + 1);
                }}
              >
                {tc("next")}
              </Button>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export function DiffList({ title, items, tone, sign }: { title: string; items: string[]; tone: string; sign: string }) {
  return (
    <div>
      <p className="font-medium">{title}</p>
      <ul className="mt-1 flex flex-col gap-1">
        {items.map((i) => (
          <li key={i} className="flex gap-2">
            <span className={cn("font-mono", tone)} aria-hidden>{sign}</span>
            {i}
          </li>
        ))}
      </ul>
    </div>
  );
}

function groupBy(opts: Option[]) {
  return opts.reduce<Record<string, Option[]>>((acc, o) => {
    (acc[o.group ?? ""] ??= []).push(o);
    return acc;
  }, {});
}
