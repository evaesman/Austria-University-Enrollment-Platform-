import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { getTelegramProvider } from "@/providers/telegram";
import { notificationText } from "@/server/notifications/notify";
import type { EmailLocale } from "@/server/notifications/email-strings";

export const LINK_CODE_TTL_MS = 15 * 60_000;

/** Telegram can be connected when a provider is configured and the `telegram` feature flag is on. */
export async function telegramStatus(userId: string) {
  const provider = getTelegramProvider();
  const flag = await db.featureFlag.findUnique({ where: { key: "telegram" } });
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { telegramChatId: true } });
  return { available: provider.enabled && !!flag?.enabled, mode: provider.mode, connected: !!user.telegramChatId };
}

/** One-time code for the deep link `t.me/<bot>?start=<code>`. Earlier unused codes stop working. */
export async function createLinkCode(userId: string) {
  const provider = getTelegramProvider();
  if (!provider.enabled) throw new Error("Telegram is not configured");
  const code = randomBytes(9).toString("base64url"); // 12 chars, allowed in /start payloads
  const now = new Date();
  await db.$transaction([
    db.telegramLinkCode.updateMany({ where: { userId, usedAt: null }, data: { usedAt: now } }),
    db.telegramLinkCode.create({ data: { userId, code, expiresAt: new Date(now.getTime() + LINK_CODE_TTL_MS) } }),
  ]);
  const link = provider.mode === "bot" && provider.username ? `https://t.me/${provider.username}?start=${code}` : null;
  return { code, link, mode: provider.mode, expiresAt: new Date(now.getTime() + LINK_CODE_TTL_MS) };
}

/** Links a chat to the user who owns the code. Returns the user's id, or null if the code is unknown, used or expired. */
export async function linkChat(code: string, chatId: string) {
  const now = new Date();
  const row = await db.telegramLinkCode.findUnique({ where: { code }, include: { user: { select: { id: true, locale: true, deletedAt: true } } } });
  if (!row || row.usedAt || row.expiresAt < now || row.user.deletedAt) return null;
  const claimed = await db.telegramLinkCode.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: now } });
  if (!claimed.count) return null;
  // A chat belongs to one account at a time.
  await db.user.updateMany({ where: { telegramChatId: chatId, id: { not: row.userId } }, data: { telegramChatId: null } });
  await db.user.update({ where: { id: row.userId }, data: { telegramChatId: chatId } });
  await getTelegramProvider()
    .sendMessage(chatId, notificationText(row.user.locale as EmailLocale, { key: "telegramConnected" }))
    .catch((e) => console.error("[telegram] confirm failed", e));
  return row.userId;
}

export async function unlinkTelegram(userId: string) {
  await db.$transaction([
    db.user.update({ where: { id: userId }, data: { telegramChatId: null } }),
    db.studentProfile.updateMany({ where: { userId, preferredChannel: "TELEGRAM" }, data: { preferredChannel: "EMAIL" } }),
  ]);
}

type Update = { message?: { text?: string; chat?: { id?: number | string } } };

/** Bot webhook: handles `/start <code>`; anything else gets a short hint. */
export async function handleTelegramUpdate(update: Update) {
  const text = update.message?.text?.trim() ?? "";
  const chatId = update.message?.chat?.id;
  if (chatId == null) return { handled: false };
  const m = text.match(/^\/start(?:@\w+)?\s+([A-Za-z0-9_-]{6,64})$/);
  if (m) {
    const userId = await linkChat(m[1]!, String(chatId));
    if (!userId) await getTelegramProvider().sendMessage(String(chatId), notificationText("en", { key: "telegramBadCode" })).catch(() => {});
    return { handled: true, linked: !!userId };
  }
  await getTelegramProvider().sendMessage(String(chatId), notificationText("en", { key: "telegramHelp" })).catch(() => {});
  return { handled: true, linked: false };
}
