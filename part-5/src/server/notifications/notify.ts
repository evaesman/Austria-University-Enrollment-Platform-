import { createTranslator } from "next-intl";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { sendEmail } from "@/providers/email";
import { renderEmail } from "./email-layout";
import { emailStrings, type EmailLocale } from "./email-strings";
import en from "../../../messages/en.json";
import ru from "../../../messages/ru.json";
import uk from "../../../messages/uk.json";
import de from "../../../messages/de.json";

const MESSAGES = { en, ru, uk, de } as const;
const appUrl = () => process.env.APP_URL || "http://localhost:3000";

export type NotifyTitle = { key: string; params?: Record<string, string | number> };

/** Text of a notification in the user's language. */
export function notificationText(locale: EmailLocale, title: NotifyTitle): string {
  const t = createTranslator({ locale, messages: MESSAGES[locale] as never, namespace: "notify" as never });
  try {
    return (t as unknown as (k: string, p?: Record<string, unknown>) => string)(title.key, title.params ?? {});
  } catch {
    return title.key;
  }
}

/**
 * In-app notification, plus email and Telegram (when connected; Telegram only if the student prefers it) unless `channels.email === false`.
 * `href` is locale-less (e.g. "/app/documents").
 */
export async function notify(
  userId: string,
  kind: string,
  title: NotifyTitle,
  href?: string,
  opts: { email?: boolean; payload?: Prisma.InputJsonValue } = {},
) {
  await db.notification.create({ data: { userId, kind, title: title as Prisma.InputJsonValue, href, payload: opts.payload } });
  if (opts.email === false) return;
  const user = await db.user.findUnique({ where: { id: userId }, select: { email: true, locale: true, deletedAt: true, telegramChatId: true, profile: { select: { preferredChannel: true } } } });
  if (!user || user.deletedAt) return;
  const locale = user.locale as EmailLocale;
  const text = notificationText(locale, title);
  const s = emailStrings[locale];
  const url = `${appUrl()}/${locale}${href ?? "/app"}`;
  // Telegram when connected. Students who chose Telegram get no email for the same event, unless Telegram fails.
  let viaTelegram = false;
  if (user.telegramChatId) {
    try {
      const { getTelegramProvider } = await import("@/providers/telegram");
      const tg = getTelegramProvider();
      if (tg.enabled) {
        await tg.sendMessage(user.telegramChatId, `${text}\n${url}`);
        viaTelegram = true;
      }
    } catch (e) {
      console.error("[telegram] send failed", e);
    }
  }
  if (viaTelegram && user.profile?.preferredChannel === "TELEGRAM") return;
  await sendEmail({ to: user.email, ...renderEmail({ subject: text, heading: text, paragraphs: [], cta: { label: s.genericCta, url }, footer: s.footer }) });
}
