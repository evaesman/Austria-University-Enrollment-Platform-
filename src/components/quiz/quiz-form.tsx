"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { QUESTIONS } from "@/server/quiz/quiz";
import { quizStartedAction, submitQuizAction } from "@/server/quiz/actions";
import { cn } from "@/lib/utils";

/** P3: one question per step, progress bar, back/next. */
export function QuizForm() {
  const t = useTranslations("quiz");
  const locale = useLocale();
  const router = useRouter();
  const [step, setStep] = React.useState(0);
  const [answers, setAnswers] = React.useState<Record<string, string | string[]>>({});
  const [busy, setBusy] = React.useState(false);
  const started = React.useRef(false);
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const q = QUESTIONS[step]!;
  const value = answers[q.id];
  const selected = Array.isArray(value) ? value : value ? [value] : [];
  const last = step === QUESTIONS.length - 1;

  React.useEffect(() => {
    headingRef.current?.focus();
  }, [step]);

  function choose(id: string) {
    if (!started.current) {
      started.current = true;
      void quizStartedAction();
    }
    if (q.kind === "single") return setAnswers((a) => ({ ...a, [q.id]: id }));
    setAnswers((a) => {
      const cur = Array.isArray(a[q.id]) ? (a[q.id] as string[]) : [];
      if (cur.includes(id)) return { ...a, [q.id]: cur.filter((x) => x !== id) };
      if (q.max && cur.length >= q.max) return a;
      return { ...a, [q.id]: [...cur, id] };
    });
  }

  async function finish() {
    setBusy(true);
    const r = await submitQuizAction({ answers, locale });
    if (!r.ok) {
      setBusy(false);
      return void toast.error(t(r.error === "rateLimited" ? "errors.rateLimited" : "errors.incomplete"));
    }
    router.push(`/${locale}/quiz/result/${r.id}`);
  }

  return (
    <div className="flex flex-col gap-6" data-testid="quiz">
      <div className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground" aria-live="polite">{t("progress", { step: step + 1, total: QUESTIONS.length })}</p>
        <Progress value={((step + (selected.length ? 1 : 0)) / QUESTIONS.length) * 100} label={t("progressLabel")} />
      </div>
      <fieldset className="flex flex-col gap-4" data-question={q.id}>
        <legend className="contents">
          <h2 ref={headingRef} tabIndex={-1} className="text-xl font-semibold outline-none">{t(`questions.${q.id}.title`)}</h2>
        </legend>
        {q.kind === "multi" && <p className="text-sm text-muted-foreground">{t("pickUpTo", { n: q.max ?? q.options.length })}</p>}
        <div className="grid gap-2 sm:grid-cols-2">
          {q.options.map((o) => {
            const on = selected.includes(o.id);
            return (
              <label
                key={o.id}
                className={cn(
                  "flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border bg-card px-4 py-3 text-sm transition-colors focus-within:ring-2 focus-within:ring-ring",
                  on ? "border-primary bg-accent text-accent-foreground" : "hover:bg-muted",
                )}
                data-option={o.id}
              >
                <input
                  type={q.kind === "single" ? "radio" : "checkbox"}
                  name={q.id}
                  value={o.id}
                  checked={on}
                  onChange={() => choose(o.id)}
                  className="sr-only"
                />
                <span className={cn("flex size-5 shrink-0 items-center justify-center border", q.kind === "single" ? "rounded-full" : "rounded", on ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40")} aria-hidden>
                  {on && <Check className="size-3.5" />}
                </span>
                {t(`questions.${q.id}.options.${o.id}`)}
              </label>
            );
          })}
        </div>
      </fieldset>
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" onClick={() => setStep((s) => s - 1)} disabled={step === 0 || busy} data-testid="quiz-back">
          <ArrowLeft />
          {t("back")}
        </Button>
        {last ? (
          <Button onClick={finish} disabled={!selected.length || busy} data-testid="quiz-finish">
            {t("finish")}
            <Check />
          </Button>
        ) : (
          <Button onClick={() => setStep((s) => s + 1)} disabled={!selected.length} data-testid="quiz-next">
            {t("next")}
            <ArrowRight />
          </Button>
        )}
      </div>
    </div>
  );
}
