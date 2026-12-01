import crypto from "node:crypto";
import { fromZonedTime } from "date-fns-tz";
import type { Prisma, Role } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { assertCan, type Actor } from "@/lib/permissions";
import { sendStaffInviteEmail } from "@/server/notifications/auth-emails";
import type { WorkingHours } from "@/lib/working-hours";

/** Admin area (spec "Admin"). Every write is admin-only and audited. */

export const STAFF_ROLES = ["AGENT", "SENIOR_AGENT", "RULES_OWNER", "ADMIN"] as const satisfies Role[];
export const AGENT_ROLES: Role[] = ["AGENT", "SENIOR_AGENT"];
const appUrl = () => process.env.APP_URL || "http://localhost:3000";
const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
const INVITE_DAYS = 7;

export class AdminError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

// ───────────────────────────── Users ─────────────────────────────

export async function listUsers() {
  return db.user.findMany({
    orderBy: [{ role: "asc" }, { name: "asc" }],
    select: { id: true, name: true, email: true, role: true, locale: true, lastSeenAt: true, createdAt: true, deletedAt: true, passwordHash: true, _count: { select: { assignedCases: { where: { deletedAt: null } } } } },
  });
}

/** Change a staff member's role. Students stay students: their accounts carry a case. */
export async function setUserRole(admin: Actor, userId: string, role: Role) {
  assertCan(admin, "admin:access");
  if (userId === admin.id) throw new AdminError("self");
  if (!(STAFF_ROLES as readonly Role[]).includes(role)) throw new AdminError("role");
  const u = await db.user.findUnique({ where: { id: userId } });
  if (!u || u.role === "STUDENT") throw new AdminError("notStaff");
  if (u.role === role) return;
  await db.user.update({ where: { id: userId }, data: { role } });
  // Sessions carry the role: end them so the next request uses the new one.
  await db.session.deleteMany({ where: { userId } });
  await audit(admin, "admin.user.role", "User", userId, { from: u.role, to: role });
}

/** Create a staff account and email a link to choose a password. */
export async function inviteStaff(admin: Actor, input: { email: string; name: string; role: Role; locale: "ru" | "uk" | "en" | "de" }) {
  assertCan(admin, "admin:access");
  if (!(STAFF_ROLES as readonly Role[]).includes(input.role)) throw new AdminError("role");
  const email = input.email.toLowerCase().trim();
  if (await db.user.findUnique({ where: { email } })) throw new AdminError("exists");
  const user = await db.user.create({ data: { email, name: input.name.trim(), role: input.role, locale: input.locale, emailVerified: new Date() } });
  if (AGENT_ROLES.includes(input.role)) {
    await db.agentProfile.create({ data: { userId: user.id, languages: [input.locale], workingHours: { days: [1, 2, 3, 4, 5], start: "09:00", end: "17:00", tz: "Europe/Vienna" } } });
  }
  const token = crypto.randomBytes(32).toString("base64url");
  await db.passwordResetToken.create({ data: { userId: user.id, tokenHash: sha(token), expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000) } });
  await sendStaffInviteEmail(email, `${appUrl()}/${input.locale}/reset-password?token=${token}`);
  await audit(admin, "admin.user.invite", "User", user.id, { email, role: input.role });
  return user;
}

/** Deactivate (or reactivate) a staff account. Their open cases stay assigned until a senior reassigns them. */
export async function setStaffActive(admin: Actor, userId: string, active: boolean) {
  assertCan(admin, "admin:access");
  if (userId === admin.id) throw new AdminError("self");
  const u = await db.user.findUnique({ where: { id: userId } });
  if (!u || u.role === "STUDENT") throw new AdminError("notStaff");
  await db.user.update({ where: { id: userId }, data: { deletedAt: active ? null : new Date() } });
  if (!active) await db.session.deleteMany({ where: { userId } });
  await audit(admin, active ? "admin.user.reactivate" : "admin.user.deactivate", "User", userId);
}

// ───────────────────────────── Packages ─────────────────────────────

export function listPackages() {
  return db.package.findMany({ orderBy: [{ track: "asc" }, { priceCents: "asc" }], include: { _count: { select: { orders: true } } } });
}

/** New prices apply to orders created afterwards; existing orders keep the price they were made with. */
export async function updatePackage(admin: Actor, id: string, input: { priceCents: number; part1Percent: number; active: boolean }) {
  assertCan(admin, "admin:access");
  const p = await db.package.findUnique({ where: { id } });
  if (!p) throw new AdminError("notFound");
  if (!Number.isInteger(input.priceCents) || input.priceCents < 0 || input.priceCents > 10_000_000) throw new AdminError("price");
  if (!Number.isInteger(input.part1Percent) || input.part1Percent < 0 || input.part1Percent > 100) throw new AdminError("percent");
  await db.package.update({ where: { id }, data: input });
  await audit(admin, "admin.package.update", "Package", id, {
    from: { priceCents: p.priceCents, part1Percent: p.part1Percent, active: p.active },
    to: input,
  });
}

// ───────────────────────────── Feature flags ─────────────────────────────

export function listFlags() {
  return db.featureFlag.findMany({ orderBy: { key: "asc" } });
}

export async function setFlag(admin: Actor, key: string, enabled: boolean) {
  assertCan(admin, "admin:access");
  const f = await db.featureFlag.findUnique({ where: { key } });
  if (!f) throw new AdminError("notFound");
  if (f.enabled === enabled) return;
  await db.featureFlag.update({ where: { key }, data: { enabled } });
  await audit(admin, "admin.flag", "FeatureFlag", f.id, { key, from: f.enabled, to: enabled });
}

// ───────────────────────────── Configuration values (8.3) ─────────────────────────────

export function listConfig() {
  return db.configValue.findMany({ orderBy: { key: "asc" } });
}

/** Parse a value typed in the admin form into the stored value's own type (number, boolean, text). */
export function coerceConfigValue(current: unknown, raw: string): Prisma.InputJsonValue {
  const s = raw.trim();
  if (typeof current === "number") {
    const n = Number(s.replace(",", "."));
    if (!s || !Number.isFinite(n)) throw new AdminError("number");
    return n;
  }
  if (typeof current === "boolean") {
    if (s !== "true" && s !== "false") throw new AdminError("boolean");
    return s === "true";
  }
  if (!s) throw new AdminError("empty");
  return s;
}

export async function updateConfig(
  admin: Actor,
  key: string,
  input: { value: string; sourceUrl: string | null; validFrom: Date; note: string | null; verify: boolean; markChecked: boolean },
) {
  assertCan(admin, "admin:access");
  const c = await db.configValue.findUnique({ where: { key } });
  if (!c) throw new AdminError("notFound");
  if (input.sourceUrl && !/^https:\/\//.test(input.sourceUrl)) throw new AdminError("url");
  const value = coerceConfigValue(c.value, input.value);
  const changed = JSON.stringify(value) !== JSON.stringify(c.value);
  const data = {
    value,
    sourceUrl: input.sourceUrl,
    validFrom: input.validFrom,
    note: input.note,
    verify: input.verify,
    // Changing the value means someone just checked it against the source.
    ...(input.markChecked || changed ? { lastCheckedAt: new Date() } : {}),
  };
  await db.configValue.update({ where: { key }, data });
  await audit(admin, "admin.config.update", "ConfigValue", c.id, {
    key,
    from: { value: c.value, sourceUrl: c.sourceUrl, validFrom: c.validFrom.toISOString(), verify: c.verify },
    to: { value, sourceUrl: input.sourceUrl, validFrom: input.validFrom.toISOString(), verify: input.verify },
  } as Prisma.InputJsonValue);
}

// ───────────────────────────── Agent availability ─────────────────────────────

export async function listAgentsWithAvailability(now = new Date()) {
  return db.user.findMany({
    where: { role: { in: AGENT_ROLES }, deletedAt: null },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      agentProfile: true,
      availability: {
        where: { startsAt: { gte: now } },
        orderBy: { startsAt: "asc" },
        take: 200,
        include: { bookings: { where: { status: "CONFIRMED" }, select: { id: true } } },
      },
    },
  });
}

export async function updateAgentProfile(admin: Actor, agentId: string, input: { languages: string[]; workingHours: WorkingHours; typicalReplyMins: number }) {
  assertCan(admin, "admin:access");
  const u = await db.user.findUnique({ where: { id: agentId } });
  if (!u || !AGENT_ROLES.includes(u.role)) throw new AdminError("notAgent");
  const { start, end, days } = input.workingHours;
  if (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end) || start >= end || !days.length) throw new AdminError("hours");
  const data = { languages: input.languages, workingHours: input.workingHours as unknown as Prisma.InputJsonValue, typicalReplyMins: input.typicalReplyMins };
  await db.agentProfile.upsert({ where: { userId: agentId }, update: data, create: { userId: agentId, ...data } });
  await audit(admin, "admin.agent.profile", "User", agentId, data as Prisma.InputJsonValue);
}

/**
 * Call slots between two local times on one day (Europe/Vienna), `minutes` long each.
 * Existing slots at the same start are kept.
 */
export function slotStarts(day: string, from: string, to: string, minutes: number, tz = "Europe/Vienna"): Date[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{2}:\d{2}$/.test(from) || !/^\d{2}:\d{2}$/.test(to)) throw new AdminError("slot");
  const start = fromZonedTime(`${day}T${from}:00`, tz);
  const end = fromZonedTime(`${day}T${to}:00`, tz);
  const out: Date[] = [];
  for (let t = start.getTime(); t + minutes * 60_000 <= end.getTime(); t += minutes * 60_000) out.push(new Date(t));
  return out;
}

export async function addSlots(admin: Actor, agentId: string, input: { day: string; from: string; to: string; minutes: number }) {
  assertCan(admin, "admin:access");
  const u = await db.user.findUnique({ where: { id: agentId } });
  if (!u || !AGENT_ROLES.includes(u.role)) throw new AdminError("notAgent");
  if (![15, 30, 45, 60].includes(input.minutes)) throw new AdminError("slot");
  const starts = slotStarts(input.day, input.from, input.to, input.minutes).filter((s) => s > new Date());
  if (!starts.length || starts.length > 48) throw new AdminError("slot");
  const res = await db.availabilitySlot.createMany({
    data: starts.map((s) => ({ agentId, startsAt: s, endsAt: new Date(s.getTime() + input.minutes * 60_000) })),
    skipDuplicates: true,
  });
  await audit(admin, "admin.agent.slots.add", "User", agentId, { ...input, created: res.count });
  return res.count;
}

/** Remove a free slot. Booked slots stay: the booking has to be cancelled first. */
export async function deleteSlot(admin: Actor, slotId: string) {
  assertCan(admin, "admin:access");
  const s = await db.availabilitySlot.findUnique({ where: { id: slotId }, include: { bookings: { where: { status: "CONFIRMED" } } } });
  if (!s) return;
  if (s.bookings.length) throw new AdminError("booked");
  await db.booking.deleteMany({ where: { slotId } }); // cancelled bookings only
  await db.availabilitySlot.delete({ where: { id: slotId } });
  await audit(admin, "admin.agent.slots.delete", "AvailabilitySlot", slotId, { agentId: s.agentId, startsAt: s.startsAt.toISOString() });
}
