import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { SignInForms } from "@/components/auth/sign-in-forms";
import { Link } from "@/i18n/navigation";

const DEMO = [
  "admin@demo.local", "rules@demo.local", "senior@demo.local", "agent.anna@demo.local", "agent.max@demo.local",
  "ivan.ru.bachelor@demo.local", "olga.ru.master@demo.local", "oksana.ua.displaced@demo.local", "lena.erasmus@demo.local",
];

export default async function SignInPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ callbackUrl?: string; error?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { callbackUrl, error } = await searchParams;
  const t = await getTranslations("auth");
  const errorKey = error === "NoAccount" ? "noAccount" : error ? "invalidCredentials" : undefined;
  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 px-4 py-10">
      <Card>
        <CardHeader>
          <h1 className="text-xl font-semibold">{t("signInTitle")}</h1>
          <CardDescription>{t("signInSubtitle")}</CardDescription>
        </CardHeader>
        <CardContent>
          <SignInForms callbackUrl={callbackUrl} initialError={errorKey} />
        </CardContent>
      </Card>
      <p className="text-center text-sm">
        {t("needAccount")}{" "}
        <Link href="/sign-up" className="font-medium text-primary hover:underline">
          {t("signUpTitle")}
        </Link>
      </p>
      {process.env.NODE_ENV !== "production" || process.env.SHOW_DEMO_LOGINS === "1" ? (
        <details className="rounded-md border bg-card p-4 text-xs">
          <summary className="cursor-pointer font-medium">{t("demoAccounts")}</summary>
          <p className="mt-2 text-muted-foreground">Password: <code>Demo1234!demo</code></p>
          <ul className="mt-2 grid gap-1">
            {DEMO.map((e) => (
              <li key={e}><code>{e}</code></li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
