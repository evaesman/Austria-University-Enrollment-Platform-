import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { PageHeader, EmptyState } from "@/components/app/states";
import { StudentChat } from "@/components/chat/chat-view";
import { getCurrentUser } from "@/lib/session";
import { getStudentCase } from "@/server/cases/student-case";
import { conversationForCase, isOnline, slaHours, STAFF_ONLINE_MS } from "@/server/chat/service";
import { listMessages } from "@/server/chat/queries";
import { conversationState } from "@/server/chat/state";
import { vaultDocsForCase } from "@/server/chat/vault";
import { db } from "@/lib/db";
import { tr } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ChatPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ item?: string }> }) {
  const { locale } = await params;
  const sp = await searchParams;
  setRequestLocale(locale);
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in`);
  const t = await getTranslations("chat");
  const c = await getStudentCase(user.id);
  if (!c) return <EmptyState title={t("title")} body={t("noCase")} />;

  const conv = await conversationForCase(c.id);
  const [{ messages, hasMore }, state, vaultDocs, sla] = await Promise.all([
    listMessages(conv, user),
    conversationState(conv),
    vaultDocsForCase(c.id),
    slaHours(),
  ]);
  const item = sp.item ? await db.checklistItem.findFirst({ where: { id: sp.item, caseId: c.id, deletedAt: null }, select: { title: true } }) : null;
  const a = c.assignedAgent;
  const agent = a
    ? {
        name: a.name,
        languages: a.agentProfile?.languages ?? [],
        workingHours: a.agentProfile?.workingHours ?? null,
        typicalReplyMins: a.agentProfile?.typicalReplyMins ?? 240,
        online: isOnline(a.lastSeenAt, STAFF_ONLINE_MS),
      }
    : null;

  return (
    <>
      <PageHeader title={t("title")} />
      <StudentChat
        conversationId={conv.id}
        initialMessages={messages}
        initialHasMore={hasMore}
        initialState={state}
        vaultDocs={vaultDocs}
        docHref={{ prefix: "/app/documents/" }}
        slaHours={sla}
        agent={agent}
        prefill={item ? t("askAbout", { title: tr(item.title, locale) }) : undefined}
      />
    </>
  );
}
