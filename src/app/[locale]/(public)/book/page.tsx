import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { BookingForm } from "@/components/booking/booking-form";
import { getCurrentUser } from "@/lib/session";
import { publicSlots } from "@/server/booking/service";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "book" });
  return { title: t("title"), description: t("intro") };
}

/** P8: book a free call. */
export default async function BookPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("book");
  const tc = await getTranslations("compliance");
  const user = await getCurrentUser();
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8 px-4 py-10">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-muted-foreground">{t("intro")}</p>
      </header>
      <BookingForm slots={await publicSlots()} defaults={{ name: user?.name ?? undefined, email: user?.email ?? undefined }} />
      <p className="text-xs text-muted-foreground">{tc("guidanceNote")}</p>
    </div>
  );
}
