"use client";
import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link, useRouter } from "@/i18n/navigation";
import { bookCallAction } from "@/server/booking/actions";
import { SlotPicker, type PublicSlot } from "./slot-picker";

const selectCls = "h-10 w-full rounded-md border bg-background px-3 text-sm";

/** P8: pick a slot, short intake, book. Works for guests and signed-in students. */
export function BookingForm({ slots, defaults }: { slots: PublicSlot[]; defaults: { name?: string; email?: string } }) {
  const t = useTranslations("book");
  const tp = useTranslations("profile");
  const locale = useLocale();
  const router = useRouter();
  const [slotId, setSlotId] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!slotId) return void toast.error(t("errors.noSlot"));
    const f = new FormData(e.currentTarget);
    start(async () => {
      const r = await bookCallAction({
        slotId,
        name: f.get("name"),
        email: f.get("email"),
        track: f.get("track") || undefined,
        citizenship: f.get("citizenship") || undefined,
        question: f.get("question") || undefined,
        locale,
        consent: f.get("consent") === "on",
      });
      if (!r.ok) return void toast.error(t(`errors.${r.error}`));
      router.push(`/book/manage/${r.token}?new=1`);
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-6" data-testid="booking-form">
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{t("step1")}</h2>
        <SlotPicker slots={slots} value={slotId} onChange={setSlotId} />
      </section>
      <section className="grid gap-4 sm:grid-cols-2">
        <h2 className="text-lg font-semibold sm:col-span-2">{t("step2")}</h2>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="name">{t("name")}</Label>
          <Input id="name" name="name" required minLength={2} autoComplete="name" defaultValue={defaults.name} data-testid="book-name" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">{t("email")}</Label>
          <Input id="email" name="email" type="email" required autoComplete="email" defaultValue={defaults.email} data-testid="book-email" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="track">{t("track")}</Label>
          <select id="track" name="track" className={selectCls} defaultValue="" data-testid="book-track">
            <option value="">{t("notSure")}</option>
            <option value="A">{t("trackA")}</option>
            <option value="B">{t("trackB")}</option>
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="citizenship">{tp("citizenship")}</Label>
          <select id="citizenship" name="citizenship" className={selectCls} defaultValue="">
            <option value="">{t("other")}</option>
            <option value="RU">{tp("country.RU")}</option>
            <option value="UA">{tp("country.UA")}</option>
          </select>
        </div>
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor="question">{t("question")}</Label>
          <textarea id="question" name="question" rows={3} maxLength={1000} className="rounded-md border bg-background px-3 py-2 text-sm" placeholder={t("questionPlaceholder")} />
        </div>
        <label className="flex items-start gap-2 text-sm sm:col-span-2">
          <input type="checkbox" name="consent" required className="mt-1" data-testid="book-consent" />
          <span>{t.rich("consent", { link: (c) => <Link href="/privacy" className="text-primary underline">{c}</Link> })}</span>
        </label>
      </section>
      <div><Button type="submit" size="lg" disabled={pending || !slotId} data-testid="book-submit">{t("submit")}</Button></div>
    </form>
  );
}
