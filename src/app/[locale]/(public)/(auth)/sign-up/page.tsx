import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { formatEur, tr } from "@/lib/utils";

export default async function SignUpPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ track?: string; package?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const t = await getTranslations("auth");
  const packages = await db.package.findMany({ where: { active: true }, orderBy: [{ track: "asc" }, { priceCents: "asc" }] });
  const preselected = packages.find((p) => p.id === sp.package || `${p.track}-${p.tier}` === sp.package);
  const initialTrack = (preselected?.track ?? (sp.track === "B" ? "B" : "A")) as "A" | "B";
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-10">
      <Card>
        <CardHeader>
          <h1 className="text-xl font-semibold">{t("signUpTitle")}</h1>
          <CardDescription>{t("signUpSubtitle")}</CardDescription>
        </CardHeader>
        <CardContent>
          <SignUpForm
            initialTrack={initialTrack}
            initialPackageId={preselected?.id}
            packages={packages.map((p) => ({ id: p.id, track: p.track, tier: p.tier, name: tr(p.name, locale), price: formatEur(p.priceCents, locale) }))}
          />
        </CardContent>
      </Card>
      <p className="text-center text-sm">
        {t("haveAccount")}{" "}
        <Link href="/sign-in" className="font-medium text-primary hover:underline">{t("signInTitle")}</Link>
      </p>
    </div>
  );
}
