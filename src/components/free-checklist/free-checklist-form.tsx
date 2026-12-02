"use client";
import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { AlertTriangle, Download, ExternalLink, Mail } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Markdown } from "@/components/app/markdown";
import { emailFreeChecklistAction, previewFreeChecklistAction } from "@/server/free-checklist/actions";
import type { FreeItem } from "@/server/free-checklist/service";

type Uni = { key: string; name: string; city: string };
type Answers = { citizenship: "RU" | "UA"; protectionStatus: string; degree: "BACHELOR" | "MASTER"; universityKey: string; educationLevel?: string; programLanguage?: string; germanLevel?: string };

const selectCls = "h-10 w-full rounded-md border bg-background px-3 text-sm";
const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
const EDU = ["SCHOOL_11Y", "COLLEGE_SPO", "BACHELOR", "SPECIALIST", "MASTER"];

/** P4: answers → real checklist preview → PDF download or email (with consent). */
export function FreeChecklistForm({ universities }: { universities: Uni[] }) {
  const t = useTranslations("freeChecklist");
  const tp = useTranslations("profile");
  const tg = useTranslations("programs");
  const locale = useLocale();
  const [a, setA] = useState<Answers>({ citizenship: "RU", protectionStatus: "NONE", degree: "BACHELOR", universityKey: universities[0]?.key ?? "" });
  const [items, setItems] = useState<FreeItem[] | null>(null);
  const [shown, setShown] = useState<Answers | null>(null);
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [pending, start] = useTransition();
  const set = (k: keyof Answers) => (e: React.ChangeEvent<HTMLSelectElement>) => setA((x) => ({ ...x, [k]: e.target.value || undefined }));
  const answers = () => Object.fromEntries(Object.entries(a).filter(([, v]) => v)) as Answers;

  const generate = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const r = await previewFreeChecklistAction(answers(), locale);
      if (!r.ok) return void toast.error(t(`errors.${r.error}`));
      setItems(r.items);
      setShown(answers());
      requestAnimationFrame(() => document.getElementById("free-result")?.focus());
    });
  };

  const download = () =>
    start(async () => {
      const res = await fetch("/api/free-checklist/pdf", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answers: shown, locale }) });
      if (!res.ok) return void toast.error(t(res.status === 429 ? "errors.rateLimited" : "errors.invalid"));
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "checklist.pdf";
      link.click();
      URL.revokeObjectURL(url);
    });

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const r = await emailFreeChecklistAction(shown, email, consent, locale);
      if (!r.ok) return void toast.error(t(`errors.${r.error}`));
      toast.success(t("sent", { email }));
    });
  };

  return (
    <div className="flex flex-col gap-8">
      <form onSubmit={generate} className="grid gap-4 rounded-lg border bg-card p-4 sm:grid-cols-2 sm:p-6" data-testid="free-form">
        <fieldset className="flex flex-col gap-2 sm:col-span-2">
          <legend className="mb-1 text-sm font-medium">{tp("citizenship")}</legend>
          <div className="flex gap-2">
            {(["RU", "UA"] as const).map((c) => (
              <label key={c} className="flex min-h-11 flex-1 cursor-pointer items-center gap-2 rounded-md border px-3 has-[:checked]:border-primary has-[:checked]:bg-accent">
                <input type="radio" name="citizenship" value={c} checked={a.citizenship === c} onChange={() => setA((x) => ({ ...x, citizenship: c }))} data-testid={`free-citizenship-${c}`} />
                {tp(`country.${c}`)}
              </label>
            ))}
          </div>
        </fieldset>
        {a.citizenship === "UA" && (
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="protectionStatus">{tp("protectionStatus")}</Label>
            <select id="protectionStatus" value={a.protectionStatus} onChange={set("protectionStatus")} className={selectCls} data-testid="free-protection">
              {["NONE", "UA_DISPLACED_BLUE_CARD", "OTHER"].map((p) => <option key={p} value={p}>{tp(`protection.${p}`)}</option>)}
            </select>
          </div>
        )}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="degree">{t("degree")}</Label>
          <select id="degree" value={a.degree} onChange={set("degree")} className={selectCls} data-testid="free-degree">
            <option value="BACHELOR">{tg("degrees.BACHELOR")}</option>
            <option value="MASTER">{tg("degrees.MASTER")}</option>
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="universityKey">{t("university")}</Label>
          <select id="universityKey" value={a.universityKey} onChange={set("universityKey")} className={selectCls} data-testid="free-university">
            {universities.map((u) => <option key={u.key} value={u.key}>{u.name}</option>)}
          </select>
        </div>
        <details className="sm:col-span-2">
          <summary className="cursor-pointer text-sm font-medium text-primary">{t("more")}</summary>
          <div className="mt-3 grid gap-4 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="educationLevel">{tp("educationLevel")}</Label>
              <select id="educationLevel" value={a.educationLevel ?? ""} onChange={set("educationLevel")} className={selectCls}>
                <option value="">{t("notSure")}</option>
                {EDU.map((x) => <option key={x} value={x}>{tp(`education.${x}`)}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="programLanguage">{t("programLanguage")}</Label>
              <select id="programLanguage" value={a.programLanguage ?? ""} onChange={set("programLanguage")} className={selectCls} data-testid="free-language">
                <option value="">{t("notSure")}</option>
                {["DE", "EN", "DE_EN"].map((x) => <option key={x} value={x}>{tg(`languages.${x}`)}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="germanLevel">{tp("germanLevel")}</Label>
              <select id="germanLevel" value={a.germanLevel ?? ""} onChange={set("germanLevel")} className={selectCls} data-testid="free-german">
                <option value="">{tp("levelNone")}</option>
                {LEVELS.map((x) => <option key={x} value={x}>{x}</option>)}
              </select>
            </div>
          </div>
        </details>
        <div className="sm:col-span-2">
          <Button type="submit" disabled={pending} data-testid="free-generate">{t("generate")}</Button>
        </div>
      </form>

      {items && (
        <section id="free-result" tabIndex={-1} className="flex flex-col gap-4 outline-none" aria-live="polite" data-testid="free-result">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">{t("resultTitle", { count: items.length })}</h2>
            <Button variant="outline" onClick={download} disabled={pending} data-testid="free-download"><Download aria-hidden />{t("download")}</Button>
          </div>
          <ol className="flex flex-col gap-2">
            {items.map((i) => (
              <li key={i.key} className="rounded-lg border bg-card p-4" data-testid="free-item" data-rule={i.key}>
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  {i.warning && <AlertTriangle className="size-4 text-status-amber" aria-hidden />}
                  {i.title}
                  {i.verify && <Badge variant="amber">{tg("verify")}</Badge>}
                </p>
                {i.instructions && <Markdown className="mt-1 text-muted-foreground">{i.instructions}</Markdown>}
                <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                  {i.dueAt && <span>{t("due", { date: new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(i.dueAt)) })}</span>}
                  <a href={i.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline"><ExternalLink className="size-3" aria-hidden />{t("source")}</a>
                </p>
              </li>
            ))}
          </ol>

          <Card>
            <CardHeader><CardTitle className="text-base">{t("emailTitle")}</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={send} className="flex flex-col gap-3" data-testid="free-email-form">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="free-email">{t("email")}</Label>
                  <Input id="free-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} data-testid="free-email" />
                </div>
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} required className="mt-1" data-testid="free-consent" />
                  <span>{t("consent")}</span>
                </label>
                <div><Button type="submit" disabled={pending || !consent} data-testid="free-send"><Mail aria-hidden />{t("send")}</Button></div>
              </form>
            </CardContent>
          </Card>
        </section>
      )}
    </div>
  );
}
