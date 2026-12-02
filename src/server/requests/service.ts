import type { Prisma, RequestStatus, RequestType } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { assertCan, type Actor } from "@/lib/permissions";
import { trackEvent } from "@/server/analytics/track";
import { notify } from "@/server/notifications/notify";
import { validAttachments } from "@/server/chat/service";
import { afterBooked, freeWhere, lockFreeSlot, newToken } from "@/server/booking/service";

export const MAX_REQUEST_LENGTH = 4000;

const ticketCase = { select: { id: true, studentId: true, assignedAgentId: true, track: true, deletedAt: true } } as const;

function resource(t: { type: RequestType; case: { studentId: string; assignedAgentId: string | null } }) {
  return { studentId: t.case.studentId, assignedAgentId: t.case.assignedAgentId, kind: t.type };
}

/** Free call slots (same window as public booking), the student's own agent first. */
export async function freeSlots(agentId: string | null, limit = 12) {
  const where: Prisma.AvailabilitySlotWhereInput = freeWhere(new Date());
  const own = agentId ? await db.availabilitySlot.findMany({ where: { ...where, agentId }, orderBy: { startsAt: "asc" }, take: limit, include: { agent: { select: { name: true } } } }) : [];
  if (own.length) return own;
  return db.availabilitySlot.findMany({ where, orderBy: { startsAt: "asc" }, take: limit, include: { agent: { select: { name: true } } } });
}

/** Refunds go to a senior agent; everything else to the case's agent. */
async function assigneeFor(type: RequestType, assignedAgentId: string | null) {
  if (type === "REFUND" || !assignedAgentId) {
    const senior = await db.user.findFirst({ where: { role: "SENIOR_AGENT", deletedAt: null }, orderBy: { createdAt: "asc" }, select: { id: true } });
    return senior?.id ?? assignedAgentId;
  }
  return assignedAgentId;
}

export async function createRequest(user: Actor, input: { type: RequestType; body: string; attachments?: string[]; slotId?: string | null; locale?: string }) {
  const c = await db.case.findFirst({ where: { studentId: user.id, deletedAt: null }, orderBy: { createdAt: "desc" }, select: { id: true, studentId: true, assignedAgentId: true, track: true } });
  if (!c) throw new Error("No case");
  assertCan(user, "request:create", c);
  const body = input.body.trim().slice(0, MAX_REQUEST_LENGTH);
  if (!body && input.type !== "BOOK_CALL") throw new Error("Empty");
  const attachments = await validAttachments(c.id, input.attachments ?? []);
  const assigneeId = await assigneeFor(input.type, c.assignedAgentId);

  let bookingId: string | null = null;
  const ticket = await db.$transaction(async (tx) => {
    let bookingNote = "";
    if (input.type === "BOOK_CALL") {
      if (!input.slotId) throw new Error("No slot");
      const slot = await lockFreeSlot(tx, input.slotId).catch(() => {
        throw new Error("Slot taken");
      });
      const booking = await tx.booking.create({ data: { slotId: slot.id, userId: user.id, track: c.track, question: body || null, locale: (input.locale ?? "en") as never, manageToken: newToken() } });
      bookingId = booking.id;
      bookingNote = `[call:${slot.startsAt.toISOString()}]`;
    }
    return tx.requestTicket.create({
      data: {
        caseId: c.id,
        type: input.type,
        body: body || bookingNote,
        assigneeId,
        messages: { create: { authorId: user.id, body: [bookingNote, body].filter(Boolean).join("\n"), attachments } },
      },
    });
  });
  if (bookingId) {
    // Confirmation email with the .ics file, like public bookings (the agent also gets the request below).
    await afterBooked(bookingId, "booked");
    await trackEvent("call_booked", { userId: user.id, caseId: c.id, track: c.track, props: { source: "request" } });
  }
  if (assigneeId) await notify(assigneeId, "REQUEST_NEW", { key: "requestNew" }, `/office/cases/${c.id}?tab=requests&req=${ticket.id}`);
  return ticket;
}

export async function getTicket(id: string) {
  const t = await db.requestTicket.findFirst({
    where: { id, deletedAt: null },
    include: {
      case: ticketCase,
      assignee: { select: { name: true } },
      messages: { orderBy: { createdAt: "asc" }, include: { author: { select: { id: true, name: true, role: true } } } },
    },
  });
  return t && !t.case.deletedAt ? t : null;
}

export async function replyToRequest(user: Actor, id: string, input: { body: string; attachments?: string[]; status?: RequestStatus | null }) {
  const t = await getTicket(id);
  if (!t) throw new Error("Not found");
  const student = user.role === "STUDENT";
  assertCan(user, student ? "request:read" : "request:answer", resource(t));
  const body = input.body.trim().slice(0, MAX_REQUEST_LENGTH);
  const attachments = await validAttachments(t.caseId, input.attachments ?? []);
  if (!body && !attachments.length && !input.status) throw new Error("Empty");
  // A student reply reopens a ticket that waited for them; staff choose the status (default: waiting for the student).
  const status: RequestStatus = student
    ? t.status === "RESOLVED" || t.status === "WAITING_STUDENT"
      ? "OPEN"
      : t.status
    : (input.status ?? "WAITING_STUDENT");
  await db.$transaction([
    ...(body || attachments.length ? [db.requestMessage.create({ data: { requestId: t.id, authorId: user.id, body, attachments } })] : []),
    db.requestTicket.update({ where: { id: t.id }, data: { status, ...(status === "RESOLVED" && !student ? { resolution: body || t.resolution } : {}) } }),
  ]);
  if (student) {
    if (t.assigneeId) await notify(t.assigneeId, "REQUEST_UPDATED", { key: "requestUpdatedStaff" }, `/office/cases/${t.caseId}?tab=requests&req=${t.id}`);
  } else {
    await audit(user, "request.reply", "RequestTicket", t.id, { status });
    await notify(t.case.studentId, "REQUEST_UPDATED", { key: "requestUpdated" }, `/app/requests/${t.id}`);
  }
}
