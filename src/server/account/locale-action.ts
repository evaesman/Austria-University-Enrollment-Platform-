"use server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";

export async function saveLocalePreference(locale: string) {
  const parsed = z.enum(["ru", "uk", "en", "de"]).safeParse(locale);
  if (!parsed.success) return;
  const user = await getCurrentUser();
  if (!user) return;
  await db.user.update({ where: { id: user.id }, data: { locale: parsed.data } });
}
