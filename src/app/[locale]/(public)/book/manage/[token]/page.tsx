import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CalendarCheck, CalendarX } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { LocalTime, ManageBooking } from "@/components/booking/manage-booking";
import { Link } from "@/i18n/navigation";
import { bookingByToken, publicSlots } from "@/server/booking/service";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Manage a booking by its secret link: see it, reschedule, cancel. */
export default async function ManageBookingPage({ params, searchParams }: { params: Promise<{ locale: string; token: string }>; searchParams: Promise<{ new?: string }> }) {
  const { locale, token } = await params;
  setRequestLocale(locale);
  const b = await bookingByToken(token);
  if (!b) notFound();
  const t = await getTranslations("book");
  const isNew = (await searchParams).new === "1";
  const past = b.slot.startsAt.getTime() < Date.now();
  const cancelled = b.status === "CANCELLED";
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-10">
      <h1 className="text-3xl font-semibold tracking-tight">{cancelled ? t("cancelledTitle") : isNew ? t("confirmedTitle") : t("manageTitle")}</h1>
      <Card data-testid="booking-card" data-status={b.status}>
        <CardContent className="flex flex-col gap-3 p-6 sm:p-6">
          <p className="flex items-start gap-3 text-lg">
            {cancelled ? <CalendarX className="mt-1 size-5 shrink-0 text-muted-foreground" aria-hidden /> : <CalendarCheck className="mt-1 size-5 shrink-0 text-primary" aria-hidden />}
            <span className={cancelled ? "text-muted-foreground line-through" : "font-medium"}><LocalTime iso={b.slot.startsAt.toISOString()} /></span>
          </p>
          <p className="text-sm text-muted-foreground">{t("withAgent", { name: (b.slot.agent.name ?? "").split(" ")[0] ?? "" })}</p>
          {!cancelled && <p className="text-sm">{t("emailSent", { email: b.guestEmail ?? b.user?.email ?? "" })}</p>}
          {!cancelled && <p className="text-sm text-muted-foreground">{t("linkNote")}</p>}
        </CardContent>
      </Card>
      {cancelled ? (
        <div><Button asChild><Link href="/book">{t("bookAgain")}</Link></Button></div>
      ) : past ? (
        <p className="text-sm text-muted-foreground">{t("pastNote")}</p>
      ) : (
        <ManageBooking token={token} slots={await publicSlots()} />
      )}
    </div>
  );
}
