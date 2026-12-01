import { getTranslations, setRequestLocale } from "next-intl/server";
import { SectionPlaceholder } from "@/components/app/section-placeholder";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("app.nav");
  return <SectionPlaceholder title={t("applicationsA")} milestone="M5" />;
}
