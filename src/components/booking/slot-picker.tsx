"use client";
import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

export type PublicSlot = { id: string; startsAt: string; endsAt: string; agent: string; languages: string[] };

/** Slots grouped by day, shown in the visitor's own time zone (rendered after mount to avoid a server/browser mismatch). */
export function SlotPicker({ slots, value, onChange }: { slots: PublicSlot[]; value: string | null; onChange: (id: string) => void }) {
  const t = useTranslations("book");
  const locale = useLocale();
  const [tz, setTz] = useState<string | null>(null);
  useEffect(() => setTz(Intl.DateTimeFormat().resolvedOptions().timeZone), []);

  const days = useMemo(() => {
    if (!tz) return [];
    const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
    const map = new Map<string, PublicSlot[]>();
    for (const s of slots) {
      const k = dayKey.format(new Date(s.startsAt));
      map.set(k, [...(map.get(k) ?? []), s]);
    }
    return [...map.entries()];
  }, [slots, tz]);
  const [day, setDay] = useState<string | null>(null);
  const active = day ?? days[0]?.[0] ?? null;

  if (!tz) return <div className="h-40 animate-pulse rounded-lg bg-muted" aria-hidden />;
  if (!slots.length) return <p className="rounded-lg border border-dashed p-6 text-center text-muted-foreground" data-testid="no-slots">{t("noSlots")}</p>;
  const dayLabel = new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", timeZone: tz });
  const timeLabel = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", timeZone: tz });

  return (
    <div className="flex flex-col gap-3" data-testid="slot-picker">
      <p className="text-sm text-muted-foreground" data-testid="slot-tz">{t("timezone", { tz })}</p>
      <div role="tablist" aria-label={t("pickDay")} className="flex gap-2 overflow-x-auto pb-1">
        {days.map(([k, list]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={k === active}
            onClick={() => setDay(k)}
            className={cn("flex min-w-20 shrink-0 flex-col items-center rounded-md border px-3 py-2 text-sm", k === active ? "border-primary bg-accent font-medium" : "hover:bg-muted")}
            data-testid="slot-day"
          >
            {dayLabel.format(new Date(list[0]!.startsAt))}
            <span className="text-xs text-muted-foreground">{t("free", { count: list.length })}</span>
          </button>
        ))}
      </div>
      <fieldset>
        <legend className="sr-only">{t("pickTime")}</legend>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {(days.find(([k]) => k === active)?.[1] ?? []).map((s) => (
            <label key={s.id} className={cn("flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-md border px-2 py-1.5 text-sm focus-within:ring-2 focus-within:ring-ring", value === s.id ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")} data-testid="slot-option">
              <input type="radio" name="slot" value={s.id} checked={value === s.id} onChange={() => onChange(s.id)} className="sr-only" />
              <span className="font-medium">{timeLabel.format(new Date(s.startsAt))}</span>
              <span className={cn("text-xs", value === s.id ? "text-primary-foreground/80" : "text-muted-foreground")}>{s.agent}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
