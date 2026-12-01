"use server";
import { getLocale } from "next-intl/server";
import { signOut } from "@/auth";

export async function signOutAction() {
  const locale = await getLocale();
  await signOut({ redirectTo: `/${locale}` });
}
