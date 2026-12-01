import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { handleTelegramUpdate } from "@/server/telegram/service";

export const dynamic = "force-dynamic";

/**
 * Telegram Bot API webhook. Register it with `setWebhook` and `secret_token=$TELEGRAM_WEBHOOK_SECRET`;
 * Telegram then sends the secret in `X-Telegram-Bot-Api-Secret-Token`.
 */
export async function POST(req: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  const given = Buffer.from(req.headers.get("x-telegram-bot-api-secret-token") ?? "");
  if (!secret || given.length !== Buffer.byteLength(secret) || !timingSafeEqual(given, Buffer.from(secret))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const update = await req.json().catch(() => null);
  if (!update) return NextResponse.json({ ok: true });
  await handleTelegramUpdate(update);
  return NextResponse.json({ ok: true }); // always 200 so Telegram doesn't retry
}
