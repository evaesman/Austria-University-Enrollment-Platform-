import { getTranslations } from "next-intl/server";
import { GraduationCap } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { LocaleSwitcher } from "./locale-switcher";
import { MobileNav } from "./mobile-nav";
import { getCurrentUser } from "@/lib/session";
import { homeFor } from "@/lib/permissions";

export async function PublicHeader() {
  const t = await getTranslations("nav");
  const tc = await getTranslations("common");
  const user = await getCurrentUser();
  const links = [
    { href: "/programs", label: t("programs") },
    { href: "/quiz", label: t("quiz") },
    { href: "/free-checklist", label: t("freeChecklist") },
    { href: "/pricing", label: t("pricing") },
    { href: "/guides", label: t("guides") },
    { href: "/stories", label: t("stories") },
  ];
  const accountHref = user ? homeFor(user.role) : "/sign-in";
  return (
    <header className="sticky top-0 z-40 border-b bg-card/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4">
        <Link href="/" aria-label={tc("appName")} className="flex items-center gap-2 font-semibold text-primary">
          <GraduationCap className="size-6" aria-hidden />
          {/* The name gives way to the nav links between 1280 and 1536 px (Russian labels are long). */}
          <span className="hidden whitespace-nowrap sm:inline xl:hidden 2xl:inline" aria-hidden>{tc("appName")}</span>
        </Link>
        <nav aria-label="Main" className="ml-2 hidden items-center gap-0.5 xl:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="whitespace-nowrap rounded-md px-2.5 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <LocaleSwitcher persist={!!user} />
          {/* Signed in, "My account" is longer than "Sign in", so the booking button waits for 2xl (students book from Requests). */}
          <Button asChild variant="outline" size="sm" className={user ? "hidden sm:inline-flex xl:hidden 2xl:inline-flex" : "hidden sm:inline-flex"}>
            <Link href="/book" className="whitespace-nowrap">{t("book")}</Link>
          </Button>
          <Button asChild size="sm">
            <Link href={accountHref}>{user ? t("myAccount") : tc("signIn")}</Link>
          </Button>
          <MobileNav links={[...links, { href: "/book", label: t("book") }]} menuLabel={tc("openMenu")} />
        </div>
      </div>
    </header>
  );
}
