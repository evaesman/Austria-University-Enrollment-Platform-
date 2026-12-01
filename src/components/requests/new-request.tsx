"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NativeSelect, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { createRequestAction } from "@/server/requests/actions";
import type { VaultDoc } from "@/components/chat/composer";

const TYPES = ["DOCUMENT_REVIEW", "BOOK_CALL", "TRANSLATION_ORDER", "DEADLINE_QUESTION", "CHANGE_PROGRAM", "REFUND", "OTHER"] as const;
export type Slot = { id: string; startsAt: string; agentName: string };

export function NewRequestForm({ vaultDocs, slots }: { vaultDocs: VaultDoc[]; slots: Slot[] }) {
  const t = useTranslations("requests");
  const locale = useLocale();
  const router = useRouter();
  const [type, setType] = React.useState<(typeof TYPES)[number]>("DEADLINE_QUESTION");
  const [body, setBody] = React.useState("");
  const [slotId, setSlotId] = React.useState<string | null>(null);
  const [att, setAtt] = React.useState<Set<string>>(new Set());
  const [busy, setBusy] = React.useState(false);
  const fmt = React.useMemo(() => new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }), [locale]);

  return (
    <form
      className="flex flex-col gap-4"
      data-testid="new-request"
      onSubmit={async (e) => {
        e.preventDefault();
        if (type === "BOOK_CALL" && !slotId) return toast.error(t("errors.slotRequired"));
        setBusy(true);
        const r = await createRequestAction({ type, body, attachments: [...att], slotId, locale });
        setBusy(false);
        if (!r.ok) return toast.error(t.has(`errors.${r.error}`) ? t(`errors.${r.error}`) : t("errors.failed"));
        toast.success(t("created"));
        router.push(`/${locale}/app/requests/${r.id}`);
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="req-type">{t("type")}</Label>
        <NativeSelect id="req-type" value={type} onChange={(e) => setType(e.target.value as (typeof TYPES)[number])} data-testid="request-type">
          {TYPES.map((x) => (
            <option key={x} value={x}>{t(`types.${x}`)}</option>
          ))}
        </NativeSelect>
        <p className="text-xs text-muted-foreground">{t(`typeHints.${type}`)}</p>
      </div>
      {type === "BOOK_CALL" && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">{t("pickSlot")}</legend>
          {slots.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noSlots")}</p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" data-testid="slot-picker">
              {slots.map((s) => (
                <button
                  type="button"
                  key={s.id}
                  onClick={() => setSlotId(s.id)}
                  aria-pressed={slotId === s.id}
                  className={cn("rounded-md border px-3 py-2 text-left text-sm hover:bg-muted", slotId === s.id && "border-primary bg-accent")}
                >
                  <span className="block font-medium">{fmt.format(new Date(s.startsAt))}</span>
                  <span className="text-xs text-muted-foreground">{t("callWith", { name: s.agentName })}</span>
                </button>
              ))}
            </div>
          )}
        </fieldset>
      )}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="req-body">{type === "BOOK_CALL" ? t("callQuestion") : t("body")}</Label>
        <Textarea id="req-body" value={body} onChange={(e) => setBody(e.target.value)} rows={4} maxLength={4000} data-testid="request-body" />
      </div>
      {vaultDocs.length > 0 && (
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 text-sm font-medium">{t("attach")}</legend>
          {vaultDocs.map((d) => (
            <label key={d.versionId} className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={att.has(d.versionId)}
                onCheckedChange={(v) =>
                  setAtt((a) => {
                    const n = new Set(a);
                    if (v === true) n.add(d.versionId);
                    else n.delete(d.versionId);
                    return n;
                  })
                }
              />
              <span className="truncate">{d.fileName}</span>
            </label>
          ))}
        </fieldset>
      )}
      <Button type="submit" className="w-fit" disabled={busy} data-testid="request-submit">
        {busy && <Loader2 className="animate-spin" />}
        {t("send")}
      </Button>
    </form>
  );
}
