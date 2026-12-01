import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";

// Interim home page. The full home page (P1) lands in M7.
export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const tc = await getTranslations("common");
  const tcomp = await getTranslations("compliance");
  return (
    <section className="mx-auto flex max-w-3xl flex-col items-start gap-6 px-4 py-16">
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{tc("appName")}</h1>
      <p className="text-muted-foreground">{tcomp("guidanceNote")}</p>
      <div className="flex gap-3">
        <Button asChild><Link href="/sign-up">{tc("signUp")}</Link></Button>
        <Button asChild variant="outline"><Link href="/sign-in">{tc("signIn")}</Link></Button>
      </div>
    </section>
  );
}
