import type { Message, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/permissions";
import { visibleCasesWhere } from "@/server/cases/office-cases";
import type { ConvWithCase } from "./service";

export type ChatAttachment = { versionId: string; documentId: string; fileName: string; type: string; mimeType: string };
export type ChatMessage = {
  id: string;
  senderType: Message["senderType"];
  senderId: string | null;
  senderName: string | null;
  body: string;
  attachments: ChatAttachment[];
  isInternal: boolean;
  createdAt: string;
  readAt: string | null;
  meta: {
    system?: { key: string; params?: Record<string, string | number> };
    referrals?: { target: string; url: string }[];
    sources?: { id: string; kind: string; label: string; checkedAt?: string | null; url?: string | null }[];
    confidence?: number;
    draftOutcome?: string;
  } | null;
};

const PAGE = 50;

/** Messages a viewer may see, oldest first. Students never get internal notes or confidence values. */
export async function listMessages(conv: ConvWithCase, viewer: Actor, opts: { after?: Date; before?: Date; ids?: string[]; limit?: number } = {}) {
  const where: Prisma.MessageWhereInput = { conversationId: conv.id, deletedAt: null };
  if (viewer.role === "STUDENT") where.isInternal = false;
  if (opts.ids) where.id = { in: opts.ids };
  if (opts.after) where.createdAt = { gt: opts.after };
  if (opts.before) where.createdAt = { lt: opts.before };
  const limit = opts.limit ?? PAGE;
  const rows = await db.message.findMany({
    where,
    orderBy: { createdAt: opts.after ? "asc" : "desc" },
    take: limit + 1,
    include: { sender: { select: { name: true } } },
  });
  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit);
  if (!opts.after) page.reverse();
  return { messages: await serialize(page, viewer), hasMore };
}

async function serialize(rows: (Message & { sender: { name: string } | null })[], viewer: Actor): Promise<ChatMessage[]> {
  const versionIds = [...new Set(rows.flatMap((r) => r.attachments))];
  const versions = versionIds.length
    ? await db.documentVersion.findMany({ where: { id: { in: versionIds } }, select: { id: true, fileName: true, mimeType: true, document: { select: { id: true, type: true, deletedAt: true } } } })
    : [];
  const vmap = new Map(versions.filter((v) => !v.document.deletedAt).map((v) => [v.id, v]));
  const staff = viewer.role !== "STUDENT";
  return rows.map((r) => {
    const raw = (r.aiMeta ?? null) as ChatMessage["meta"] & Record<string, unknown>;
    let meta: ChatMessage["meta"] = null;
    if (raw) {
      meta = { system: raw.system, referrals: raw.referrals, sources: raw.sources };
      if (staff) {
        meta.confidence = raw.confidence;
        meta.draftOutcome = raw.draftOutcome;
      }
    }
    return {
      id: r.id,
      senderType: r.senderType,
      senderId: r.senderId,
      senderName: r.sender?.name ?? null,
      body: r.body,
      attachments: r.attachments
        .map((id) => vmap.get(id))
        .filter(Boolean)
        .map((v) => ({ versionId: v!.id, documentId: v!.document.id, fileName: v!.fileName, type: v!.document.type, mimeType: v!.mimeType })),
      isInternal: r.isInternal,
      createdAt: r.createdAt.toISOString(),
      readAt: r.readAt?.toISOString() ?? null,
      meta,
    };
  });
}

export type ChatDraft = {
  id: string;
  replyToMessageId: string;
  body: string;
  confidence: number | null;
  needsHuman: boolean;
  reason: string | null;
  sources: { id: string; label: string; checkedAt?: string | null; kind: string }[];
  postCheckOk: boolean;
  createdAt: string;
};

export async function pendingDrafts(conversationId: string): Promise<ChatDraft[]> {
  const rows = await db.aiDraft.findMany({ where: { conversationId, status: "PENDING" }, orderBy: { createdAt: "desc" }, take: 1 });
  return rows.map((d) => {
    const m = (d.aiMeta ?? {}) as { confidence?: number; needsHuman?: boolean; reason?: string; sources?: ChatDraft["sources"]; postCheck?: { ok: boolean } };
    return {
      id: d.id,
      replyToMessageId: d.replyToMessageId,
      body: d.body,
      confidence: m.confidence ?? null,
      needsHuman: !!m.needsHuman,
      reason: m.reason ?? null,
      sources: m.sources ?? [],
      postCheckOk: m.postCheck?.ok ?? true,
      createdAt: d.createdAt.toISOString(),
    };
  });
}

/** The staff chat inbox: escalated and waiting first, then longest waiting, then most recent. */
export async function listInbox(user: Actor) {
  const rows = await db.conversation.findMany({
    where: { case: visibleCasesWhere(user), lastMessageAt: { not: null } },
    include: {
      case: { select: { id: true, track: true, handlerMode: true, student: { select: { name: true, email: true, locale: true } }, assignedAgent: { select: { name: true } } } },
      messages: { where: { isInternal: false, deletedAt: null }, orderBy: { createdAt: "desc" }, take: 1, select: { body: true, senderType: true, aiMeta: true } },
    },
    take: 200,
  });
  const score = (r: (typeof rows)[number]) => (r.escalated && r.waitingSince ? 0 : r.waitingSince ? 1 : 2);
  return rows.sort((a, b) => {
    const s = score(a) - score(b);
    if (s) return s;
    if (a.waitingSince && b.waitingSince) return a.waitingSince.getTime() - b.waitingSince.getTime();
    return (b.lastMessageAt?.getTime() ?? 0) - (a.lastMessageAt?.getTime() ?? 0);
  });
}

export async function officeChatBadge(user: Actor) {
  const agg = await db.conversation.aggregate({ where: { case: visibleCasesWhere(user) }, _sum: { unreadForAgent: true } });
  return agg._sum.unreadForAgent ?? 0;
}
