import { getTranslations, setRequestLocale } from "next-intl/server";
import { MailCheck, CheckCircle2, XCircle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { verifyEmailToken } from "@/server/auth/actions";

export default async function VerifyPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ token?: string; email?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { token, email } = await searchParams;
  const t = await getTranslations("auth");
  const tc = await getTranslations("common");
  let state: "sent" | "ok" | "fail" = "sent";
  if (token && email) state = (await verifyEmailToken(email, token)) ? "ok" : "fail";
  const Icon = state === "ok" ? CheckCircle2 : state === "fail" ? XCircle : MailCheck;
  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <Card>
        <CardContent className="flex flex-col items-center gap-4 p-8 text-center sm:p-8">
          <Icon className={state === "fail" ? "size-10 text-status-red" : "size-10 text-primary"} aria-hidden />
          <h1 className="text-xl font-semibold">{state === "sent" ? t("verifyTitle") : state === "ok" ? t("emailVerified") : t("verifyFailed")}</h1>
          {state === "sent" && <p className="text-sm text-muted-foreground">{t("verifyBody")}</p>}
          <Button asChild variant="outline">
            <Link href={state === "sent" ? "/sign-in" : "/app"}>{state === "sent" ? tc("back") : tc("continue")}</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
