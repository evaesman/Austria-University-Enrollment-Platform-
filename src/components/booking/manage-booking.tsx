"use client";
import { useEffect, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { cancelBookingAction, rescheduleBookingAction } from "@/server/booking/actions";
import { SlotPicker, type PublicSlot } from "./slot-picker";

/** Time in the visitor's time zone (after mount). */
export function LocalTime({ iso }: { iso: string }) {
  const locale = useLocale();
  const [text, setText] = useState<string>("");
  useEffect(() => setText(new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short" }).format(new Date(iso))), [iso, locale]);
  return <span data-testid="booking-time">{text}</span>;
}

export function ManageBooking({ token, slots }: { token: string; slots: PublicSlot[] }) {
  const t = useTranslations("book");
  const router = useRouter();
  const [moving, setMoving] = useState(false);
  const [slotId, setSlotId] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const run = (fn: () => ReturnType<typeof cancelBookingAction>, okMsg: string) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) return void toast.error(t(`errors.${r.error}`));
      toast.success(okMsg);
      setMoving(false);
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-4">
      {moving ? (
        <>
          <SlotPicker slots={slots} value={slotId} onChange={setSlotId} />
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => slotId && run(() => rescheduleBookingAction(token, slotId), t("rescheduled"))} disabled={!slotId || pending} data-testid="reschedule-confirm">{t("confirmReschedule")}</Button>
            <Button variant="ghost" onClick={() => setMoving(false)}>{t("keep")}</Button>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setMoving(true)} disabled={pending} data-testid="reschedule">{t("reschedule")}</Button>
          <Button variant="ghost" className="text-destructive" onClick={() => run(() => cancelBookingAction(token), t("cancelledToast"))} disabled={pending} data-testid="cancel-booking">{t("cancel")}</Button>
        </div>
      )}
    </div>
  );
}
