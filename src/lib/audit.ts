import { headers } from "next/headers";
import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import type { Actor } from "@/lib/permissions";

/** Record every write by a non-student (and staff document views). */
export async function audit(
  actor: Actor | null,
  action: string,
  entity: string,
  entityId?: string | null,
  diff?: Prisma.InputJsonValue,
) {
  if (actor && actor.role === "STUDENT") return;
  let ip: string | null = null;
  try {
    const h = await headers();
    ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip");
  } catch {
    // outside a request (jobs, seed)
  }
  await db.auditLog.create({
    data: { actorId: actor?.id ?? null, action, entity, entityId: entityId ?? null, diff: diff ?? undefined, ip },
  });
}
