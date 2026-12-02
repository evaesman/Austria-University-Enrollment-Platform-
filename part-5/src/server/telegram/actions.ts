"use server";
import { requireUser } from "@/lib/session";
import { rateLimit } from "@/lib/rate-limit";
import { getTelegramProvider } from "@/providers/telegram";
import { createLinkCode, linkChat, telegramStatus, unlinkTelegram } from "./service";

export async function createTelegramLinkAction() {
  const user = await requireUser();
  if (!rateLimit(`tg-code:${user.id}`, 5, 60_000).ok) return { ok: false as const, error: "rateLimited" };
  const s = await telegramStatus(user.id);
  if (!s.available) return { ok: false as const, error: "unavailable" };
  const r = await createLinkCode(user.id);
  return { ok: true as const, code: r.code, link: r.link, mode: r.mode, expiresAt: r.expiresAt.toISOString() };
}

/** Dev mode only: plays the bot's part so the flow works without Telegram. */
export async function devConfirmTelegramAction(code: string) {
  const user = await requireUser();
  if (getTelegramProvider().mode !== "dev") return { ok: false as const };
  const linked = await linkChat(code, `dev-${user.id}`);
  return { ok: linked === user.id };
}

export async function disconnectTelegramAction() {
  const user = await requireUser();
  await unlinkTelegram(user.id);
  return { ok: true as const };
}
