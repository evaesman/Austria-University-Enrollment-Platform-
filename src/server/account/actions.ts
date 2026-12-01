"use server";
import { revalidatePath } from "next/cache";
import { verify } from "@node-rs/argon2";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { notify } from "@/server/notifications/notify";
import { DELETION_GRACE_DAYS } from "./data";

export async function requestAccountDeletion(password: string) {
  const user = await requireUser(["STUDENT"]);
  const u = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  if (u.passwordHash && !(await verify(u.passwordHash, password))) return { ok: false as const, error: "wrongPassword" };
  const at = new Date();
  await db.user.update({ where: { id: user.id }, data: { deletionRequestedAt: at } });
  const date = new Date(at.getTime() + DELETION_GRACE_DAYS * 86_400_000).toISOString().slice(0, 10);
  await notify(user.id, "ACCOUNT_DELETION", { key: "deletionScheduled", params: { date } }, "/app/profile");
  revalidatePath("/[locale]/app", "layout");
  return { ok: true as const };
}

export async function cancelAccountDeletion() {
  const user = await requireUser(["STUDENT"]);
  await db.user.update({ where: { id: user.id }, data: { deletionRequestedAt: null } });
  await notify(user.id, "ACCOUNT_DELETION", { key: "deletionCancelled" }, "/app/profile", { email: false });
  revalidatePath("/[locale]/app", "layout");
  return { ok: true as const };
}
