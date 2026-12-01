"use client";
import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { CheckCircle2, Eye, Send, CalendarCheck, Archive } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConditionsBuilder } from "./conditions-builder";
import { ANCHORS, CATEGORIES, DOC_TYPES, type Condition, type Produces } from "@/server/rules/types";
import type { RuleFormInput } from "@/lib/schemas/rule";
import { archiveRule, markRuleChecked, previewRule, publishRule, ruleImpact, saveRuleDraft } from "@/server/rules/admin-actions";

type Props = {
  initial: RuleFormInput & { status?: string; version?: number };
  owners: { id: string; name: string }[];
  sampleCases: { id: string; label: string; track: "A" | "B" }[];
  canWrite: boolean;
  canPublish: boolean;
};

const LOCALES = ["en", "ru", "uk", "de"] as const;

function normalize(c: Condition): Condition {
  return "all" in c || "any" in c ? c : { all: [c] };
}

export function RuleEditor({ initial, owners, sampleCases, canWrite, canPublish }: Props) {
  const t = useTranslations("rules");
  const tc = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const [rule, setRule] = useState<RuleFormInput>({ ...initial, conditions: normalize(initial.conditions) });
  const [jsonMode, setJsonMode] = useState(false);
  const [jsonText, setJsonText] = useState(JSON.stringify(rule.conditions, null, 2));
  const [pending, start] = useTransition();
  const [sample, setSample] = useState(sampleCases.find((c) => c.track === rule.track)?.id ?? "");
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof previewRule>> | null>(null);
  const [impact, setImpact] = useState<Awaited<ReturnType<typeof ruleImpact>> | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);
  const [push, setPush] = useState(true);
  const isDraft = initial.status === "DRAFT";
  const readOnly = !canWrite;

  const set = <K extends keyof RuleFormInput>(k: K, v: RuleFormInput[K]) => setRule((r) => ({ ...r, [k]: v }));
  const setProd = (patch: Partial<Produces>) => setRule((r) => ({ ...r, produces: { ...r.produces, ...patch } }));

  const current = (): RuleFormInput | null => {
    if (!jsonMode) return rule;
    try {
      return { ...rule, conditions: JSON.parse(jsonText) };
    } catch {
      toast.error(t("invalidJson"));
      return null;
    }
  };

  const save = () =>
    start(async () => {
      const r = current();
      if (!r) return;
      const res = await saveRuleDraft(r);
      if (!res.ok) {
        toast.error(res.error === "keyExists" ? t("keyExists") : res.error);
        return;
      }
      toast.success(t("draftSaved"));
      router.push(`/office/rules/${res.id}`);
      router.refresh();
    });

  const runPreview = () =>
    start(async () => {
      const r = current();
      if (!r || !sample) return;
      setPreview(await previewRule(r, sample, locale));
    });

  const openPublish = () =>
    start(async () => {
      if (!initial.id) return;
      setImpact(await ruleImpact(initial.id));
      setPublishOpen(true);
    });

  const doPublish = () =>
    start(async () => {
      if (!initial.id) return;
      const res = await publishRule(initial.id, { pushUpdates: push });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(t("published", { count: res.pushed }));
      setPublishOpen(false);
      router.refresh();
    });

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>{t("basics")}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <FormField id="rule-key" label={t("key")} hint={t("keyHint")}>
              <Input value={rule.key} onChange={(e) => set("key", e.target.value)} disabled={readOnly || !!initial.id} className="font-mono" />
            </FormField>
            <FormField id="rule-track" label={t("track")}>
              <NativeSelect value={rule.track} onChange={(e) => set("track", e.target.value as "A" | "B")} disabled={readOnly || !!initial.id}>
                <option value="A">{t("trackA")}</option>
                <option value="B">{t("trackB")}</option>
              </NativeSelect>
            </FormField>
            <FormField id="rule-source-url" label={t("sourceUrl")}>
              <Input type="url" value={rule.sourceUrl} onChange={(e) => set("sourceUrl", e.target.value)} disabled={readOnly} />
            </FormField>
            <FormField id="rule-source-name" label={t("sourceName")}>
              <Input value={rule.sourceName} onChange={(e) => set("sourceName", e.target.value)} disabled={readOnly} />
            </FormField>
            <FormField id="rule-owner" label={t("owner")}>
              <NativeSelect value={rule.ownerId ?? ""} onChange={(e) => set("ownerId", e.target.value || null)} disabled={readOnly}>
                <option value="">—</option>
                {owners.map((o) => (
                  <option key={o.id} value={o.id}>{o.name}</option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField id="rule-interval" label={t("reviewInterval")}>
              <Input type="number" min={7} max={730} value={rule.reviewIntervalDays} onChange={(e) => set("reviewIntervalDays", Number(e.target.value))} disabled={readOnly} />
            </FormField>
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" checked={rule.verify} onChange={(e) => set("verify", e.target.checked)} disabled={readOnly} className="size-4" />
              {t("verifyFlag")}
            </label>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("texts")}</CardTitle>
            <CardDescription>{t("textsHint")}</CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="en">
              <TabsList>
                {LOCALES.map((l) => (
                  <TabsTrigger key={l} value={l}>{l.toUpperCase()}</TabsTrigger>
                ))}
              </TabsList>
              {LOCALES.map((l) => (
                <TabsContent key={l} value={l} className="flex flex-col gap-4">
                  <FormField id={`title-${l}`} label={t("ruleTitle")}>
                    <Input value={rule.title[l]} onChange={(e) => set("title", { ...rule.title, [l]: e.target.value })} disabled={readOnly} data-testid={`rule-title-${l}`} />
                  </FormField>
                  <FormField id={`desc-${l}`} label={t("instructions")}>
                    <Textarea rows={5} value={rule.description[l]} onChange={(e) => set("description", { ...rule.description, [l]: e.target.value })} disabled={readOnly} />
                  </FormField>
                </TabsContent>
              ))}
            </Tabs>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>{t("conditions")}</CardTitle>
              <CardDescription>{t("conditionsHint")}</CardDescription>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                if (jsonMode) {
                  try {
                    set("conditions", normalize(JSON.parse(jsonText)));
                    setJsonMode(false);
                  } catch {
                    toast.error(t("invalidJson"));
                  }
                } else {
                  setJsonText(JSON.stringify(rule.conditions, null, 2));
                  setJsonMode(true);
                }
              }}
            >
              {jsonMode ? t("visualEditor") : t("jsonEditor")}
            </Button>
          </CardHeader>
          <CardContent>
            {jsonMode ? (
              <Textarea rows={12} className="font-mono text-xs" value={jsonText} onChange={(e) => setJsonText(e.target.value)} aria-label={t("conditions")} disabled={readOnly} />
            ) : (
              <fieldset disabled={readOnly}>
                <ConditionsBuilder value={rule.conditions} onChange={(c) => set("conditions", c)} />
              </fieldset>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("produces")}</CardTitle>
            <CardDescription>{t("producesHint")}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <FormField id="p-category" label={t("category")}>
              <NativeSelect value={rule.produces.category} onChange={(e) => setProd({ category: e.target.value as Produces["category"] })} disabled={readOnly}>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField id="p-doc" label={t("documentType")}>
              <NativeSelect value={rule.produces.requiredDocumentType ?? ""} onChange={(e) => setProd({ requiredDocumentType: (e.target.value || null) as Produces["requiredDocumentType"] })} disabled={readOnly}>
                <option value="">—</option>
                {DOC_TYPES.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField id="p-anchor" label={t("dueRelativeTo")}>
              <NativeSelect
                value={rule.produces.due?.relativeTo ?? ""}
                onChange={(e) => setProd({ due: e.target.value ? { relativeTo: e.target.value as (typeof ANCHORS)[number], offsetDays: rule.produces.due?.offsetDays ?? 0 } : null })}
                disabled={readOnly}
              >
                <option value="">{t("noDue")}</option>
                {ANCHORS.map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField id="p-offset" label={t("offsetDays")} hint={t("offsetHint")}>
              <Input
                type="number"
                value={rule.produces.due?.offsetDays ?? 0}
                disabled={readOnly || !rule.produces.due}
                onChange={(e) => rule.produces.due && setProd({ due: { ...rule.produces.due, offsetDays: Number(e.target.value) } })}
              />
            </FormField>
            <FormField id="p-order" label={t("order")}>
              <Input type="number" value={rule.produces.order ?? 100} onChange={(e) => setProd({ order: Number(e.target.value) })} disabled={readOnly} />
            </FormField>
            <div className="flex flex-col justify-end gap-2 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" className="size-4" checked={!!rule.produces.warning} onChange={(e) => setProd({ warning: e.target.checked })} disabled={readOnly} />
                {t("isWarning")}
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" className="size-4" checked={!!rule.produces.deadline} onChange={(e) => setProd({ deadline: e.target.checked })} disabled={readOnly} />
                {t("createsDeadline")}
              </label>
            </div>
          </CardContent>
        </Card>

        {canWrite && (
          <div className="flex flex-wrap justify-end gap-2">
            {initial.id && (
              <Button type="button" variant="outline" onClick={() => start(async () => { await markRuleChecked(initial.id!); toast.success(t("markedChecked")); router.refresh(); })} disabled={pending} data-testid="mark-checked">
                <CalendarCheck />{t("markChecked")}
              </Button>
            )}
            {initial.id && initial.status === "PUBLISHED" && canPublish && (
              <Button type="button" variant="ghost" onClick={() => start(async () => { await archiveRule(initial.id!); router.refresh(); })} disabled={pending}>
                <Archive />{t("archive")}
              </Button>
            )}
            <Button type="button" variant={isDraft ? "outline" : "default"} onClick={save} disabled={pending} data-testid="rule-save">
              {initial.status === "PUBLISHED" || initial.status === "ARCHIVED" ? t("saveAsNewVersion") : t("saveDraft")}
            </Button>
            {isDraft && canPublish && (
              <Button type="button" onClick={openPublish} disabled={pending} data-testid="rule-publish">
                <Send />{t("publish")}
              </Button>
            )}
          </div>
        )}
      </div>

      <aside className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Eye className="size-4" aria-hidden />{t("preview")}</CardTitle>
            <CardDescription>{t("previewHint")}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <NativeSelect aria-label={t("sampleProfile")} value={sample} onChange={(e) => setSample(e.target.value)} data-testid="preview-case">
              {sampleCases.filter((c) => c.track === rule.track).map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </NativeSelect>
            <Button type="button" variant="outline" onClick={runPreview} disabled={pending || !sample} data-testid="preview-run">{t("runPreview")}</Button>
            {preview?.ok && (
              <div className="flex flex-col gap-2 text-sm" data-testid="preview-result">
                <p className={preview.matches ? "text-status-green" : "text-muted-foreground"}>
                  {preview.matches ? t("previewMatches") : t("previewNoMatch")}
                </p>
                <ol className="flex max-h-96 flex-col gap-1 overflow-y-auto">
                  {preview.items.map((i) => (
                    <li key={i.key} className={i.isThisRule ? "rounded bg-accent px-2 py-1 font-medium" : "px-2 py-1"}>
                      {i.title}
                      <span className="ml-2 text-xs text-muted-foreground">{i.category}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </CardContent>
        </Card>
      </aside>

      <Dialog open={publishOpen} onOpenChange={setPublishOpen}>
        <DialogContent closeLabel={tc("close")}>
          <DialogHeader>
            <DialogTitle>{t("publishTitle", { key: rule.key, version: initial.version ?? 1 })}</DialogTitle>
            <DialogDescription data-testid="impact-summary">
              {impact ? t("impact", { count: impact.affected.length, total: impact.total }) : tc("loading")}
            </DialogDescription>
          </DialogHeader>
          {impact && impact.affected.length > 0 && (
            <ul className="max-h-48 overflow-y-auto text-sm">
              {impact.affected.map((a) => (
                <li key={a.caseId} className="flex justify-between gap-2 border-b py-1.5">
                  <span>{a.student}</span>
                  <span className="text-xs text-muted-foreground">+{a.added} −{a.removed} ~{a.changed}</span>
                </li>
              ))}
            </ul>
          )}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4" checked={push} onChange={(e) => setPush(e.target.checked)} data-testid="push-updates" />
            {t("pushUpdates")}
          </label>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPublishOpen(false)}>{tc("cancel")}</Button>
            <Button onClick={doPublish} disabled={pending} data-testid="confirm-publish"><CheckCircle2 />{t("publish")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
