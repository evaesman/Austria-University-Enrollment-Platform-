import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { PageHeader } from "@/components/app/states";
import { LiveCount } from "@/components/app/live-badges";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/session";
import { getStudentCase } from "@/server/cases/student-case";
import { tr } from "@/lib/utils";

// Interim dashboard (greeting + case line). Full dashboard cards land in M8.
export default async function DashboardPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in`);
  const t = await getTranslations("dashboard");
  const c = await getStudentCase(user.id);
  const target = c?.track === "B" ? c?.targetErasmusPartner?.hostUniversityName : c?.targetProgram?.university.name;
  const unread = c?.conversation?.unreadForStudent ?? 0;
  const tc = await getTranslations("chat");
  return (
    <>
    <PageHeader
      title={t("greeting", { name: user.name.split(" ")[0] ?? user.name })}
      description={
        c ? (
          <span data-testid="case-line">
            {t(c.track === "A" ? "trackA" : "trackB")}
            {target ? ` · ${target}` : ""}
            {c.package ? ` · ${tr(c.package.name, locale)}` : ""}
          </span>
        ) : (
          t("noCase")
        )
      }
    />
    {c && (
      <Card className="max-w-md" data-testid="dashboard-chat-card">
        <CardContent className="flex items-center gap-4 p-4">
          <span className="relative flex size-10 items-center justify-center rounded-full bg-accent text-accent-foreground">
            <MessageCircle className="size-5" aria-hidden />
            <LiveCount navKey="chat" initial={unread} className="absolute -top-1 -right-1 min-w-5 rounded-full bg-status-red px-1.5 text-center text-[11px] font-semibold text-white" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-medium">{tc("card.title")}</p>
            <p className="text-sm text-muted-foreground">{c.assignedAgent ? tc("card.with", { name: c.assignedAgent.name }) : tc("card.unassigned")}</p>
          </div>
          <Button asChild size="sm" variant="outline">
            <Link href="/app/chat">{tc("card.open")}</Link>
          </Button>
        </CardContent>
      </Card>
    )}
    </>
  );
}
