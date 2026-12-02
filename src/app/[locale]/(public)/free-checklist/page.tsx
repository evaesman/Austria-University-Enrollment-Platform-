import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { FreeChecklistForm } from "@/components/free-checklist/free-checklist-form";
import { Link } from "@/i18n/navigation";
import { freeChecklistUniversities } from "@/server/free-checklist/service";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "freeChecklist" });
  return { title: t("metaTitle"), description: t("intro") };
}

/** P4 free checklist tool (degree applicants). */
export default async function FreeChecklistPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("freeChecklist");
  const tc = await getTranslations("compliance");
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8 px-4 py-10">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-muted-foreground">{t("intro")}</p>
        <p className="text-sm text-muted-foreground">{t("erasmusHint")} <Link href="/sign-up?track=B" className="text-primary underline-offset-4 hover:underline">{t("erasmusLink")}</Link></p>
      </header>
      <FreeChecklistForm universities={await freeChecklistUniversities()} />
      <p className="text-xs text-muted-foreground">{tc("guidanceNote")} {tc("noGuarantee")}</p>
    </div>
  );
}
