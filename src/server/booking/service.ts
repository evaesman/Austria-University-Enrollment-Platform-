import crypto from "node:crypto";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { createTranslator } from "next-intl";
import { db } from "@/lib/db";
import { buildIcs } from "@/lib/ics";
import { sendEmail } from "@/providers/email";
import { renderEmail } from "@/server/notifications/email-layout";
import { notify } from "@/server/notifications/notify";
import { trackEvent } from "@/server/analytics/track";
import en from "../../../messages/en.json";
import ru from "../../../messages/ru.json";
import uk from "../../../messages/uk.json";
import de from "../../../messages/de.json";

const MESSAGES = { en, ru, uk, de } as const;
type L = keyof typeof MESSAGES;
const appUrl = () => process.env.APP_URL || "http://localhost:3000";
const organizer = () => (process.env.EMAIL_FROM?.match(/<([^>]+)>/)?.[1] ?? process.env.EMAIL_FROM) || "no-reply@example.eu";
/** Bookable from this far ahead, up to this many days out. */
const LEAD_MS = 24 * 3600_000;
const HORIZON_DAYS = 21;

export const freeWhere = (now: Date): Prisma.AvailabilitySlotWhereInput => ({
  startsAt: { gte: new Date(now.getTime() + LEAD_MS), lte: new Date(now.getTime() + HORIZON_DAYS * 86_400_000) },
  bookings: { none: { status: "CONFIRMED" } },
  agent: { deletedAt: null },
});

/** P8: free slots for the public booking page (agent first name and languages only). */
export async function publicSlots(now = new Date()) {
  const slots = await db.availabilitySlot.findMany({
    where: freeWhere(now),
    orderBy: { startsAt: "asc" },
    take: 200,
    include: { agent: { select: { name: true, agentProfile: { select: { languages: true } } } } },
  });
  return slots.map((s) => ({ id: s.id, startsAt: s.startsAt.toISOString(), endsAt: s.endsAt.toISOString(), agent: (s.agent.name ?? "").split(" ")[0], languages: s.agent.agentProfile?.languages ?? [] }));
}

/**
 * Lock the slot row, then check it is still free and bookable. Two people clicking the same slot
 * at once: the second waits for the lock and then sees the first booking.
 */
export async function lockFreeSlot(tx: Prisma.TransactionClient, slotId: string, now = new Date()) {
  await tx.$queryRaw`SELECT id FROM "AvailabilitySlot" WHERE id = ${slotId} FOR UPDATE`;
  const slot = await tx.availabilitySlot.findFirst({ where: { id: slotId, ...freeWhere(now) } });
  if (!slot) throw new Error("slotTaken");
  return slot;
}

export const guestBookingSchema = z.object({
  slotId: z.string().min(1),
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email().max(200),
  track: z.enum(["A", "B"]).optional(),
  citizenship: z.enum(["RU", "UA"]).optional(),
  question: z.string().trim().max(1000).optional(),
  locale: z.enum(["ru", "uk", "en", "de"]).catch("en"),
  consent: z.literal(true),
});

export async function createGuestBooking(raw: unknown, ctx: { userId?: string | null; anonId?: string | null }) {
  const input = guestBookingSchema.parse(raw);
  const booking = await db.$transaction(async (tx) => {
    const slot = await lockFreeSlot(tx, input.slotId);
    return tx.booking.create({
      data: {
        slotId: slot.id,
        userId: ctx.userId ?? null,
        guestName: input.name,
        guestEmail: input.email,
        track: input.track ?? null,
        citizenship: input.citizenship ?? null,
        question: input.question || null,
        locale: input.locale,
        manageToken: newToken(),
      },
    });
  });
  await afterBooked(booking.id, "booked");
  await trackEvent("call_booked", { userId: ctx.userId, anonId: ctx.anonId, track: input.track ?? null, props: { source: "public" } });
  return booking;
}

export const newToken = () => crypto.randomBytes(24).toString("base64url");

export function bookingByToken(token: string) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  return db.booking.findUnique({ where: { manageToken: token }, include: { slot: { include: { agent: { select: { id: true, name: true } } } }, user: { select: { email: true, name: true } } } });
}

export async function cancelBooking(token: string) {
  const b = await bookingByToken(token);
  if (!b || b.status !== "CONFIRMED") throw new Error("notFound");
  if (b.slot.startsAt.getTime() < Date.now()) throw new Error("past");
  await db.booking.update({ where: { id: b.id }, data: { status: "CANCELLED" } });
  await afterBooked(b.id, "cancelled");
}

/** Move the booking to another free slot. Same booking and link; the calendar entry is updated. */
export async function rescheduleBooking(token: string, slotId: string) {
  const b = await bookingByToken(token);
  if (!b || b.status !== "CONFIRMED") throw new Error("notFound");
  if (b.slot.startsAt.getTime() < Date.now()) throw new Error("past");
  await db.$transaction(async (tx) => {
    const slot = await lockFreeSlot(tx, slotId);
    await tx.booking.update({ where: { id: b.id }, data: { slotId: slot.id } });
  });
  await afterBooked(b.id, "rescheduled");
}

type Kind = "booked" | "rescheduled" | "cancelled";

/**
 * Confirmation email with the .ics file to the student, and a notification to the agent.
 * Never throws: the booking itself is already saved, and the manage page shows it either way.
 */
export async function afterBooked(bookingId: string, kind: Kind) {
  try {
    await sendBookingMessages(bookingId, kind);
  } catch (e) {
    console.error("[booking] confirmation failed", bookingId, e);
  }
}

async function sendBookingMessages(bookingId: string, kind: Kind) {
  const b = await db.booking.findUniqueOrThrow({ where: { id: bookingId }, include: { slot: { include: { agent: { select: { id: true, name: true } } } }, user: { select: { email: true, name: true, locale: true } } } });
  const to = b.guestEmail ?? b.user?.email;
  const locale = ((b.user?.locale ?? b.locale) as L) || "en";
  const t = createTranslator({ locale, messages: MESSAGES[locale] as never, namespace: "book.mail" as never }) as unknown as (k: string, p?: Record<string, string>) => string;
  const when = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Vienna", timeZoneName: "short" }).format(b.slot.startsAt);
  const manageUrl = `${appUrl()}/${locale}/book/manage/${b.manageToken}`;
  // Each change bumps the calendar SEQUENCE so calendar apps replace the old entry.
  const sequence = await db.auditLog.count({ where: { entity: "Booking", entityId: b.id } });
  await db.auditLog.create({ data: { action: `booking.${kind}`, entity: "Booking", entityId: b.id, actorId: b.userId } });
  if (to) {
    const ics = buildIcs({
      uid: `booking-${b.id}@study-austria`,
      sequence,
      start: b.slot.startsAt,
      end: b.slot.endsAt,
      summary: t("eventTitle"),
      // TODO(mvp): video link per booking (the agent sends it by email for now). See TODO.md.
      description: `${t("eventBody")}\n${manageUrl}`,
      url: manageUrl,
      organizerEmail: organizer(),
      attendeeEmail: to,
      cancelled: kind === "cancelled",
    });
    await sendEmail({
      to,
      attachments: [{ filename: "call.ics", content: ics, contentType: `text/calendar; charset=utf-8; method=${kind === "cancelled" ? "CANCEL" : "REQUEST"}` }],
      ...renderEmail({
        subject: t(`${kind}Subject`),
        heading: t(`${kind}Heading`),
        paragraphs: [t(`${kind}Body`, { when }), ...(kind === "cancelled" ? [] : [t("manageHint")])],
        cta: kind === "cancelled" ? { label: t("bookAgain"), url: `${appUrl()}/${locale}/book` } : { label: t("manage"), url: manageUrl },
        footer: t("footer"),
      }),
    });
  }
  const who = b.guestName ?? b.user?.name ?? "";
  await notify(b.slot.agentId, "CALL_BOOKED", { key: kind === "cancelled" ? "callCancelled" : kind === "rescheduled" ? "callRescheduled" : "callBooked", params: { name: who, when } }, "/office/calls", { email: true });
}

/** Office: upcoming calls. Agents see their own; seniors and admins see everyone's. */
export function upcomingCalls(user: { id: string; role: string }, now = new Date()) {
  const own = user.role === "AGENT";
  return db.booking.findMany({
    where: { slot: { startsAt: { gte: new Date(now.getTime() - 2 * 3600_000) }, ...(own ? { agentId: user.id } : {}) } },
    orderBy: { slot: { startsAt: "asc" } },
    take: 100,
    include: { slot: { include: { agent: { select: { name: true } } } }, user: { select: { name: true, email: true, cases: { where: { deletedAt: null }, select: { id: true }, take: 1 } } } },
  });
}
