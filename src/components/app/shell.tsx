"use client";
import { useEffect, useState } from "react";
import {
  LayoutDashboard, User, Compass, ListChecks, FileText, FileSignature, LifeBuoy, MessageCircle, CreditCard,
  Inbox, AlertTriangle, BookOpen, BarChart3, Settings, MoreHorizontal, GraduationCap, CalendarClock, type LucideIcon,
} from "lucide-react";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";

const ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard, profile: User, choice: Compass, checklist: ListChecks, documents: FileText,
  applications: FileSignature, requests: LifeBuoy, chat: MessageCircle, billing: CreditCard,
  cases: Inbox, exceptions: AlertTriangle, rules: BookOpen, analytics: BarChart3, admin: Settings, calls: CalendarClock,
};

export type NavItem = { href: string; label: string; icon: keyof typeof ICONS | string; badge?: number; attention?: boolean; key: string };

function isActive(pathname: string, href: string, exact: boolean) {
  return exact ? pathname === href : pathname === href || pathname.startsWith(href + "/");
}

function BadgeDot({ n, attention }: { n?: number; attention?: boolean }) {
  if (n && n > 0)
    return (
      <span className="ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-status-red px-1.5 text-[11px] font-semibold text-white">
        {n > 99 ? "99+" : n}
      </span>
    );
  if (attention) return <span className="ml-auto size-2 rounded-full bg-status-amber" aria-hidden />;
  return null;
}

export function Shell({
  homeHref,
  brand,
  items: itemsInput,
  mobileKeys,
  topRight,
  footerNote,
  moreLabel,
  children,
}: {
  homeHref: string;
  brand: string;
  items: NavItem[];
  mobileKeys: string[];
  topRight: React.ReactNode;
  footerNote?: string;
  moreLabel: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  // Live badge counts (from LiveUpdates) override the server-rendered ones until the next render.
  const [live, setLive] = useState<Record<string, number | boolean>>({});
  useEffect(() => {
    const h = (e: Event) => setLive((e as CustomEvent<Record<string, number | boolean>>).detail);
    window.addEventListener("badges:update", h);
    return () => window.removeEventListener("badges:update", h);
  }, []);
  useEffect(() => setLive({}), [itemsInput]);
  const items = itemsInput.map((i) => ({
    ...i,
    badge: typeof live[i.key] === "number" ? (live[i.key] as number) : i.badge,
    attention: typeof live[i.key] === "boolean" ? (live[i.key] as boolean) : i.attention,
  }));
  const primary = mobileKeys.map((k) => items.find((i) => i.key === k)).filter(Boolean) as NavItem[];
  const rest = items.filter((i) => !mobileKeys.includes(i.key));
  const restBadge = rest.reduce((s, i) => s + (i.badge ?? 0), 0);

  return (
    <div className="flex min-h-dvh">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r bg-card lg:flex">
        <Link href={homeHref} className="flex h-16 items-center gap-2 border-b px-5 font-semibold text-primary">
          <GraduationCap className="size-6" aria-hidden />
          {brand}
        </Link>
        <nav aria-label="Sections" className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-3">
          {items.map((item) => {
            const Icon = ICONS[item.icon] ?? LayoutDashboard;
            const active = isActive(pathname, item.href, item.href === homeHref);
            return (
              <Link
                key={item.key}
                href={item.href}
                data-testid={`nav-${item.key}`}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-10 items-center gap-3 rounded-md px-3 py-2 text-sm",
                  active ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <Icon className="size-4 shrink-0" aria-hidden />
                <span className="truncate">{item.label}</span>
                <BadgeDot n={item.badge} attention={item.attention} />
              </Link>
            );
          })}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b bg-card/95 px-4 backdrop-blur">
          <Link href={homeHref} aria-label={brand} className="flex items-center gap-2 font-semibold text-primary lg:hidden">
            <GraduationCap className="size-6" aria-hidden />
            <span className="hidden sm:inline" aria-hidden>{brand}</span>
          </Link>
          <div className="ml-auto flex items-center gap-1">{topRight}</div>
        </header>
        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-28 lg:pb-10">
          {children}
        </main>
        {footerNote && (
          <footer className="mx-auto mb-24 w-full max-w-6xl px-4 lg:mb-6">
            <p className="text-xs text-muted-foreground" data-testid="guidance-note">{footerNote}</p>
          </footer>
        )}
      </div>

      {/* Mobile bottom tab bar */}
      <nav aria-label="Sections" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t bg-card pb-[env(safe-area-inset-bottom)] lg:hidden">
        {primary.map((item) => {
          const Icon = ICONS[item.icon] ?? LayoutDashboard;
          const active = isActive(pathname, item.href, item.href === homeHref);
          return (
            <Link
              key={item.key}
              href={item.href}
              data-testid={`tab-${item.key}`}
              aria-current={active ? "page" : undefined}
              className={cn("relative flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-[11px]", active ? "text-primary" : "text-muted-foreground")}
            >
              <Icon className="size-5" aria-hidden />
              <span className="max-w-full truncate">{item.label}</span>
              {(item.badge ?? 0) > 0 && (
                <span className="absolute top-1.5 right-[calc(50%-18px)] min-w-4 rounded-full bg-status-red px-1 text-[10px] font-semibold text-white">
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className="relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] text-muted-foreground"
        >
          <MoreHorizontal className="size-5" aria-hidden />
          {moreLabel}
          {restBadge > 0 && (
            <span className="absolute top-1.5 right-[calc(50%-18px)] min-w-4 rounded-full bg-status-red px-1 text-[10px] font-semibold text-white">{restBadge}</span>
          )}
        </button>
      </nav>
      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom">
          <SheetTitle className="mb-3 font-semibold">{moreLabel}</SheetTitle>
          <nav className="flex flex-col gap-1">
            {rest.map((item) => {
              const Icon = ICONS[item.icon] ?? LayoutDashboard;
              return (
                <Link key={item.key} href={item.href} onClick={() => setMoreOpen(false)} className="flex min-h-12 items-center gap-3 rounded-md px-3 hover:bg-muted">
                  <Icon className="size-5" aria-hidden />
                  {item.label}
                  <BadgeDot n={item.badge} attention={item.attention} />
                </Link>
              );
            })}
          </nav>
        </SheetContent>
      </Sheet>
    </div>
  );
}
