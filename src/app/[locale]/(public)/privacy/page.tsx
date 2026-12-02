import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { LegalPageView } from "@/components/public/legal-page";
import { legalDoc } from "@/content/legal";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: legalDoc("privacy", locale).title };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <LegalPageView page="privacy" locale={locale} />;
}
