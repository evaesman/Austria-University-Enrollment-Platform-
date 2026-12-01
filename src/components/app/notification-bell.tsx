"use client";
import { useEffect, useState, useTransition } from "react";
import { Bell } from "lucide-react";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Link } from "@/i18n/navigation";
import { fetchNotifications, markNotificationsRead } from "@/server/notifications/actions";
import { cn } from "@/lib/utils";

type Item = Awaited<ReturnType<typeof fetchNotifications>>[number];

export function NotificationBell({ initial }: { initial: Item[] }) {
  const t = useTranslations("common");
  const tn = useTranslations("notify");
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const [items, setItems] = useState(initial);
  const [open, setOpen] = useState(false);
  const [, start] = useTransition();
  const unread = items.filter((i) => !i.readAt).length;

  // Refresh periodically; chat and other live events also nudge via the "app:refresh-notifications" event.
  useEffect(() => {
    const load = () => fetchNotifications().then(setItems).catch(() => {});
    const iv = setInterval(load, 30_000);
    window.addEventListener("app:refresh-notifications", load);
    return () => {
      clearInterval(iv);
      window.removeEventListener("app:refresh-notifications", load);
    };
  }, []);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`${t("notifications")}${unread ? ` (${unread})` : ""}`} data-testid="notification-bell" className="relative">
          <Bell className="size-5" />
          {unread > 0 && (
            <span className="absolute top-1.5 right-1.5 min-w-4 rounded-full bg-status-red px-1 text-[10px] font-semibold text-white" data-testid="notification-count">
              {unread}
            </span>
          )}
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="max-w-sm">
        <div className="mb-4 flex items-center justify-between pr-8">
          <SheetTitle className="text-lg font-semibold">{t("notifications")}</SheetTitle>
          {unread > 0 && (
            <Button
              variant="link"
              size="sm"
              onClick={() =>
                start(async () => {
                  await markNotificationsRead();
                  setItems((xs) => xs.map((x) => ({ ...x, readAt: x.readAt ?? new Date().toISOString() })));
                })
              }
            >
              {t("markAllRead")}
            </Button>
          )}
        </div>
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("noNotifications")}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {items.map((n) => {
              const text = tn.has(n.title.key) ? tn(n.title.key, n.title.params ?? {}) : n.title.key;
              const body = (
                <div className={cn("rounded-md p-3 text-sm", !n.readAt && "bg-accent")}>
                  <p>{text}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{format.relativeTime(new Date(n.createdAt), now)}</p>
                </div>
              );
              return (
                <li key={n.id}>
                  {n.href ? (
                    <Link href={n.href} onClick={() => { setOpen(false); start(() => markNotificationsRead([n.id])); }}>
                      {body}
                    </Link>
                  ) : (
                    body
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </SheetContent>
    </Sheet>
  );
}
