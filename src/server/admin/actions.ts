"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { Role } from "@prisma/client";
import { requireUser } from "@/lib/session";
import {
  AdminError,
  addSlots,
  deleteSlot,
  inviteStaff,
  setFlag,
  setStaffActive,
  setUserRole,
  updateAgentProfile,
  updateConfig,
  updatePackage,
} from "./service";

type Result = { ok: true; count?: number } | { ok: false; error: string };

async function run(fn: (admin: Awaited<ReturnType<typeof requireUser>>) => Promise<number | void>): Promise<Result> {
  const admin = await requireUser(["ADMIN"]);
  try {
    const count = await fn(admin);
    revalidatePath("/[locale]/office/admin", "page");
    return { ok: true, ...(typeof count === "number" ? { count } : {}) };
  } catch (e) {
    if (e instanceof AdminError) return { ok: false, error: e.code };
    if (e instanceof z.ZodError) return { ok: false, error: "invalid" };
    console.error("[admin]", e);
    return { ok: false, error: "unknown" };
  }
}

export async function setUserRoleAction(raw: unknown) {
  return run(async (a) => {
    const i = z.object({ userId: z.string(), role: z.nativeEnum(Role) }).parse(raw);
    await setUserRole(a, i.userId, i.role);
  });
}

export async function inviteStaffAction(raw: unknown) {
  return run(async (a) => {
    const i = z
      .object({ email: z.string().trim().email().max(200), name: z.string().trim().min(2).max(100), role: z.nativeEnum(Role), locale: z.enum(["ru", "uk", "en", "de"]) })
      .parse(raw);
    await inviteStaff(a, i);
  });
}

export async function setStaffActiveAction(raw: unknown) {
  return run(async (a) => {
    const i = z.object({ userId: z.string(), active: z.boolean() }).parse(raw);
    await setStaffActive(a, i.userId, i.active);
  });
}

export async function updatePackageAction(raw: unknown) {
  return run(async (a) => {
    const i = z.object({ id: z.string(), priceEur: z.number().min(0).max(100_000), part1Percent: z.number().int().min(0).max(100), active: z.boolean() }).parse(raw);
    await updatePackage(a, i.id, { priceCents: Math.round(i.priceEur * 100), part1Percent: i.part1Percent, active: i.active });
  });
}

export async function setFlagAction(raw: unknown) {
  return run(async (a) => {
    const i = z.object({ key: z.string().max(100), enabled: z.boolean() }).parse(raw);
    await setFlag(a, i.key, i.enabled);
  });
}

export async function updateConfigAction(raw: unknown) {
  return run(async (a) => {
    const i = z
      .object({
        key: z.string().max(100),
        value: z.string().max(500),
        sourceUrl: z.string().trim().max(500).optional(),
        validFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        note: z.string().trim().max(500).optional(),
        verify: z.boolean(),
        markChecked: z.boolean(),
      })
      .parse(raw);
    await updateConfig(a, i.key, {
      value: i.value,
      sourceUrl: i.sourceUrl || null,
      validFrom: new Date(`${i.validFrom}T00:00:00Z`),
      note: i.note || null,
      verify: i.verify,
      markChecked: i.markChecked,
    });
  });
}

const hhmm = z.string().regex(/^\d{2}:\d{2}$/);

export async function updateAgentProfileAction(raw: unknown) {
  return run(async (a) => {
    const i = z
      .object({
        agentId: z.string(),
        languages: z.array(z.enum(["ru", "uk", "en", "de"])).min(1),
        days: z.array(z.number().int().min(1).max(7)).min(1),
        start: hhmm,
        end: hhmm,
        typicalReplyMins: z.number().int().min(5).max(7 * 24 * 60),
      })
      .parse(raw);
    await updateAgentProfile(a, i.agentId, { languages: i.languages, workingHours: { days: [...new Set(i.days)].sort(), start: i.start, end: i.end, tz: "Europe/Vienna" }, typicalReplyMins: i.typicalReplyMins });
  });
}

export async function addSlotsAction(raw: unknown) {
  return run(async (a) => {
    const i = z.object({ agentId: z.string(), day: z.string(), from: hhmm, to: hhmm, minutes: z.number().int() }).parse(raw);
    return addSlots(a, i.agentId, i);
  });
}

export async function deleteSlotAction(slotId: string) {
  return run(async (a) => {
    await deleteSlot(a, z.string().parse(slotId));
  });
}
