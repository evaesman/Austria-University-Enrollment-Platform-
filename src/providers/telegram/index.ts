/**
 * Optional Telegram provider. Disabled gracefully when TELEGRAM_BOT_TOKEN is missing.
 */
export interface TelegramProvider {
  enabled: boolean;
  sendMessage(chatId: string, text: string): Promise<void>;
}

class BotApiTelegramProvider implements TelegramProvider {
  enabled = true;
  constructor(private token: string) {}
  async sendMessage(chatId: string, text: string) {
    const res = await fetch(`https://api.telegram.org/bot${this.token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
    });
    if (!res.ok) throw new Error(`Telegram error ${res.status}`);
  }
}

class DisabledTelegramProvider implements TelegramProvider {
  enabled = false;
  async sendMessage() {}
}

export function getTelegramProvider(): TelegramProvider {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  return token ? new BotApiTelegramProvider(token) : new DisabledTelegramProvider();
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
