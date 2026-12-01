import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/app/states";
import { getCurrentUser } from "@/lib/session";
import { getStudentCase } from "@/server/cases/student-case";
import { tr } from "@/lib/utils";

// Interim dashboard (greeting + case line). Full dashboard cards land in M8.
export default async function DashboardPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in`);
  const t = await getTranslations("dashboard");
  const c = await getStudentCase(user.id);
  const target = c?.track === "B" ? c?.targetErasmusPartner?.hostUniversityName : c?.targetProgram?.university.name;
  return (
    <PageHeader
      title={t("greeting", { name: user.name.split(" ")[0] ?? user.name })}
      description={
        c ? (
          <span data-testid="case-line">
            {t(c.track === "A" ? "trackA" : "trackB")}
            {target ? ` · ${target}` : ""}
            {c.package ? ` · ${tr(c.package.name, locale)}` : ""}
          </span>
        ) : (
          t("noCase")
        )
      }
    />
  );
}
