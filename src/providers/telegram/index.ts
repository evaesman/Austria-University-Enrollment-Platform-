/**
 * Optional Telegram provider. Disabled gracefully when TELEGRAM_BOT_TOKEN is missing.
 */
export interface TelegramProvider {
  enabled: boolean;
  /** "bot": real Bot API; "dev": local fallback that logs messages and links chats without Telegram; "off": not configured. */
  mode: "bot" | "dev" | "off";
  /** Bot username for t.me deep links (bot mode only). */
  username?: string;
  sendMessage(chatId: string, text: string): Promise<void>;
}

class BotApiTelegramProvider implements TelegramProvider {
  enabled = true;
  mode = "bot" as const;
  constructor(
    private token: string,
    public username?: string,
  ) {}
  async sendMessage(chatId: string, text: string) {
    const res = await fetch(`https://api.telegram.org/bot${this.token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
    });
    if (!res.ok) throw new Error(`Telegram error ${res.status}`);
  }
}

/** Local fallback (TELEGRAM_DEV=1 without a bot token; local and e2e only): messages go to the server log and to `devOutbox`. */
export const devOutbox: { chatId: string; text: string; at: Date }[] = [];
class DevTelegramProvider implements TelegramProvider {
  enabled = true;
  mode = "dev" as const;
  async sendMessage(chatId: string, text: string) {
    devOutbox.push({ chatId, text, at: new Date() });
    if (devOutbox.length > 100) devOutbox.shift();
    console.log(`[telegram:dev] -> ${chatId}: ${text}`);
  }
}

class DisabledTelegramProvider implements TelegramProvider {
  enabled = false;
  mode = "off" as const;
  async sendMessage() {}
}

export function getTelegramProvider(): TelegramProvider {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (token) return new BotApiTelegramProvider(token, process.env.TELEGRAM_BOT_USERNAME || undefined);
  // Local and e2e only; the pre-launch checklist says to leave TELEGRAM_DEV unset in production.
  if (process.env.TELEGRAM_DEV === "1") return new DevTelegramProvider();
  return new DisabledTelegramProvider();
}

export async function sendTelegramIfConnected(chatId: string | null | undefined, text: string) {
  const p = getTelegramProvider();
  if (!p.enabled || !chatId) return;
  try {
    await p.sendMessage(chatId, text);
  } catch (err) {
    console.error("[telegram] send failed", err);
  }
}
