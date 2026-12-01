import { cache } from "react";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { ForbiddenError, type Actor } from "@/lib/permissions";
import type { Role } from "@prisma/client";

export type SessionUser = Actor & { email: string; name: string; locale: string };

/** Current user from the session, re-checked against the DB (role changes and deletions apply immediately). */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;
  const u = await db.user.findUnique({
    where: { id },
    select: { id: true, role: true, email: true, name: true, locale: true, deletedAt: true },
  });
  if (!u || u.deletedAt) return null;
  return { id: u.id, role: u.role, email: u.email, name: u.name, locale: u.locale };
});

export class UnauthorizedError extends Error {
  status = 401;
}

export async function requireUser(roles?: Role[]): Promise<SessionUser> {
  const u = await getCurrentUser();
  if (!u) throw new UnauthorizedError("Not signed in");
  if (roles && !roles.includes(u.role)) throw new ForbiddenError();
  return u;
}
