import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { Shell, type NavItem } from "@/components/app/shell";
import { LocaleSwitcher } from "@/components/app/locale-switcher";
import { NotificationBell } from "@/components/app/notification-bell";
import { UserMenu } from "@/components/app/user-menu";
import { LiveUpdates } from "@/components/app/live-badges";
import { officeChatBadge } from "@/server/chat/queries";
import { getCurrentUser } from "@/lib/session";
import { canEnterPath, isStaff } from "@/lib/permissions";
import { fetchNotifications } from "@/server/notifications/actions";
import { db } from "@/lib/db";

export default async function OfficeLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in`);
  if (!isStaff(user.role)) redirect(`/${locale}/app`);

  await db.user.update({ where: { id: user.id }, data: { lastSeenAt: new Date() } });
  const t = await getTranslations("office.nav");
  const tc = await getTranslations("common");
  const tr = await getTranslations("office.roles");
  const notifications = await fetchNotifications();

  const all: NavItem[] = [
    { key: "cases", href: "/office/cases", label: t("cases"), icon: "cases" },
    { key: "chat", href: "/office/chat", label: t("chat"), icon: "chat", badge: canEnterPath(user.role, "/office/chat") ? await officeChatBadge(user) : 0 },
    { key: "calls", href: "/office/calls", label: t("calls"), icon: "calls" },
    { key: "exceptions", href: "/office/exceptions", label: t("exceptions"), icon: "exceptions" },
    { key: "rules", href: "/office/rules", label: t("rules"), icon: "rules" },
    { key: "analytics", href: "/office/analytics", label: t("analytics"), icon: "analytics" },
    { key: "admin", href: "/office/admin", label: t("admin"), icon: "admin" },
  ];
  const items = all.filter((i) => canEnterPath(user.role, i.href));

  return (
    <Shell
      homeHref={items[0]?.href ?? "/office"}
      brand={`${tc("appName")} · Office`}
      items={items}
      mobileKeys={items.slice(0, 5).map((i) => i.key)}
      moreLabel={tc("more")}
      topRight={
        <>
          <LocaleSwitcher persist />
          <NotificationBell initial={notifications} />
          <UserMenu name={user.name} roleLabel={tr(user.role)} signOutLabel={tc("signOut")} />
          <LiveUpdates />
        </>
      }
    >
      {children}
    </Shell>
  );
}
