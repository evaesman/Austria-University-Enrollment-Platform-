import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { Shell, type NavItem } from "@/components/app/shell";
import { LocaleSwitcher } from "@/components/app/locale-switcher";
import { NotificationBell } from "@/components/app/notification-bell";
import { UserMenu } from "@/components/app/user-menu";
import { LiveBadges } from "@/components/app/live-badges";
import { getCurrentUser } from "@/lib/session";
import { getStudentBadges, getStudentCase } from "@/server/cases/student-case";
import { fetchNotifications } from "@/server/notifications/actions";
import { db } from "@/lib/db";

export default async function StudentLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in`);
  if (user.role !== "STUDENT") redirect(`/${locale}/office`);

  await db.user.update({ where: { id: user.id }, data: { lastSeenAt: new Date() } });
  const t = await getTranslations("app.nav");
  const tc = await getTranslations("common");
  const tcomp = await getTranslations("compliance");
  const tr = await getTranslations("office.roles");
  const c = await getStudentCase(user.id);
  const badges = await getStudentBadges(c?.id);
  const notifications = await fetchNotifications();

  const items: NavItem[] = [
    { key: "dashboard", href: "/app", label: t("dashboard"), icon: "dashboard" },
    { key: "profile", href: "/app/profile", label: t("profile"), icon: "profile" },
    { key: "choice", href: "/app/choice", label: t("choice"), icon: "choice" },
    { key: "checklist", href: "/app/checklist", label: t("checklist"), icon: "checklist", attention: badges.checklist },
    { key: "documents", href: "/app/documents", label: t("documents"), icon: "documents", badge: badges.documents },
    { key: "applications", href: "/app/applications", label: c?.track === "B" ? t("applicationsB") : t("applicationsA"), icon: "applications" },
    { key: "requests", href: "/app/requests", label: t("requests"), icon: "requests", badge: badges.requests },
    { key: "chat", href: "/app/chat", label: t("chat"), icon: "chat", badge: badges.chat },
    { key: "billing", href: "/app/billing", label: t("billing"), icon: "billing" },
  ];

  return (
    <Shell
      homeHref="/app"
      brand={tc("appName")}
      items={items}
      mobileKeys={["dashboard", "checklist", "documents", "chat", "applications"]}
      moreLabel={tc("more")}
      footerNote={tcomp("guidanceNote")}
      topRight={
        <>
          <LocaleSwitcher persist />
          <NotificationBell initial={notifications} />
          <UserMenu name={user.name} roleLabel={tr(user.role)} signOutLabel={tc("signOut")} links={[{ href: "/app/profile", label: t("profile") }]} />
          {c?.conversation && <LiveBadges conversationId={c.conversation.id} />}
        </>
      }
    >
      {children}
    </Shell>
  );
}
