import type { Channel } from "@prisma/client";
import { db } from "@/lib/db";
import { tr } from "@/lib/utils";
import { notify } from "@/server/notifications/notify";

/** Reminders go out 14, 7, 3 and 1 days before the internal target date (dueAt − bufferDays). */
export const REMINDER_DAYS = [14, 7, 3, 1] as const;
const DAY = 86_400_000;

export function targetDate(d: { dueAt: Date; bufferDays: number }) {
  return new Date(d.dueAt.getTime() - d.bufferDays * DAY);
}

/** Reminder send times for a deadline that are still ahead of `now`. */
export function reminderSchedule(d: { dueAt: Date; bufferDays: number }, now = new Date()) {
  const target = targetDate(d);
  return REMINDER_DAYS.map((days) => ({ days, sendAt: new Date(target.getTime() - days * DAY) })).filter((r) => r.sendAt > now);
}

/**
 * Makes sure every live deadline has its pending reminders, on the student's preferred channel.
 * Idempotent: unsent reminders follow a changed due date; reminders already sent are kept. A due, unchanged reminder
 * is left for `sendDueReminders`. Slots already in the past are never created (no burst of late reminders).
 */
export async function syncReminders(now = new Date()) {
  const deadlines = await db.deadline.findMany({
    where: { deletedAt: null, dueAt: { gt: now }, case: { deletedAt: null, stage: { not: "CLOSED" } } },
    include: { reminders: true, case: { select: { student: { select: { profile: { select: { preferredChannel: true } } } } } } },
  });
  let created = 0;
  for (const d of deadlines) {
    const channel: Channel = d.case.student.profile?.preferredChannel ?? "EMAIL";
    const target = targetDate(d);
    for (const days of REMINDER_DAYS) {
      const sendAt = new Date(target.getTime() - days * DAY);
      const existing = d.reminders.find((x) => x.daysBefore === days);
      if (existing) {
        if (existing.sentAt) continue;
        if (existing.sendAt.getTime() !== sendAt.getTime()) {
          // The due date moved: follow it, but drop a slot that is now in the past rather than send it late.
          if (sendAt <= now) await db.reminder.delete({ where: { id: existing.id } });
          else await db.reminder.update({ where: { id: existing.id }, data: { sendAt, channel } });
        } else if (existing.channel !== channel) {
          await db.reminder.update({ where: { id: existing.id }, data: { channel } });
        }
        continue;
      }
      if (sendAt <= now) continue;
      await db.reminder.create({ data: { deadlineId: d.id, checklistItemId: d.relatedChecklistItemId, channel, daysBefore: days, sendAt } });
      created++;
    }
  }
  return { deadlines: deadlines.length, created };
}

/** Sends reminders that are due. Reminders for finished or removed items are closed without sending. */
export async function sendDueReminders(now = new Date()) {
  const due = await db.reminder.findMany({
    where: { sentAt: null, sendAt: { lte: now } },
    include: {
      deadline: { include: { checklistItem: { select: { status: true } }, case: { select: { studentId: true, deletedAt: true, stage: true, student: { select: { locale: true, deletedAt: true } } } } } },
    },
    orderBy: { sendAt: "asc" },
    take: 500,
  });
  let sent = 0;
  let skipped = 0;
  for (const r of due) {
    const d = r.deadline;
    const done = d?.checklistItem && ["DONE", "NOT_APPLICABLE"].includes(d.checklistItem.status);
    const dead = !d || d.deletedAt || d.case.deletedAt || d.case.stage === "CLOSED" || d.case.student.deletedAt;
    // Claim the reminder first so two job runs never send it twice.
    const claimed = await db.reminder.updateMany({ where: { id: r.id, sentAt: null }, data: { sentAt: now } });
    if (!claimed.count) continue;
    if (dead || done) {
      skipped++;
      continue;
    }
    const days = Math.max(0, Math.round((targetDate(d).getTime() - now.getTime()) / DAY));
    await notify(d.case.studentId, "deadlineReminder", { key: "deadlineReminder", params: { title: tr(d.title, d.case.student.locale), days } }, "/app/checklist", {
      payload: { deadlineId: d.id, daysBefore: r.daysBefore, channel: r.channel },
    });
    sent++;
  }
  return { sent, skipped };
}
