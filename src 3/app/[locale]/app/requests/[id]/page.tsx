import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/app/states";
import { StatusChip } from "@/components/app/status-chip";
import { RequestThread } from "@/components/requests/thread";
import { RequestReply } from "@/components/requests/request-reply";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/session";
import { can } from "@/lib/permissions";
import { getTicket } from "@/server/requests/service";

export const dynamic = "force-dynamic";

export default async function RequestPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in`);
  const ticket = await getTicket(id);
  if (!ticket || !can(user, "request:read", { studentId: ticket.case.studentId, assignedAgentId: ticket.case.assignedAgentId })) notFound();
  const t = await getTranslations("requests");
  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2 w-fit">
        <Link href="/app/requests"><ArrowLeft />{t("back")}</Link>
      </Button>
      <PageHeader title={t(`types.${ticket.type}`)} description={<span className="flex items-center gap-2"><StatusChip status={ticket.status} />{ticket.assignee ? t("handledBy", { name: ticket.assignee.name }) : null}</span>} />
      <Card>
        <CardContent className="flex flex-col gap-6 p-4 sm:p-6">
          <RequestThread ticket={ticket} viewerId={user.id} docHref="/app/documents/" />
          <RequestReply requestId={ticket.id} staff={false} currentStatus={ticket.status} />
        </CardContent>
      </Card>
    </>
  );
}
