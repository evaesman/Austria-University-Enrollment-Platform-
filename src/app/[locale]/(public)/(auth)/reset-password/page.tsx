import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { ResetPasswordForm, ResetRequestForm } from "@/components/auth/reset-forms";

export default async function ResetPasswordPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { token } = await searchParams;
  const t = await getTranslations("auth");
  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <Card>
        <CardHeader>
          <h1 className="text-xl font-semibold">{t("resetTitle")}</h1>
          {!token && <CardDescription>{t("resetSubtitle")}</CardDescription>}
        </CardHeader>
        <CardContent>{token ? <ResetPasswordForm token={token} /> : <ResetRequestForm />}</CardContent>
      </Card>
    </div>
  );
}
