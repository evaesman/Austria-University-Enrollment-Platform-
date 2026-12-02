import { useTranslations } from "next-intl";
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import type { Finding } from "@/server/documents/service";
import { cn } from "@/lib/utils";

const ICON = { FAIL: AlertCircle, WARN: AlertTriangle, INFO: Info } as const;
const TONE = { FAIL: "text-status-red", WARN: "text-status-amber", INFO: "text-muted-foreground" } as const;

/** Findings in plain language; known codes are translated, others show the AI's own sentence. */
export function FindingsList({ findings, emptyText }: { findings: Finding[]; emptyText?: string }) {
  const t = useTranslations("documents.findings");
  if (!findings.length) {
    return emptyText ? (
      <p className="flex items-center gap-2 text-sm text-status-green"><CheckCircle2 className="size-4" />{emptyText}</p>
    ) : null;
  }
  return (
    <ul className="flex flex-col gap-2" data-testid="findings">
      {findings.map((f, i) => {
        const Icon = ICON[f.severity] ?? Info;
        const text = t.has(f.code) ? t(f.code, f.params ?? {}) : f.message;
        return (
          <li key={i} className="flex gap-2 text-sm" data-code={f.code} data-severity={f.severity}>
            <Icon className={cn("mt-0.5 size-4 shrink-0", TONE[f.severity])} aria-label={f.severity} />
            <span>{text}</span>
          </li>
        );
      })}
    </ul>
  );
}
