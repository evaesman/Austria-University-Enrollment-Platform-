"use server";
import { z } from "zod";
import { getTranslations } from "next-intl/server";
import { rateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import { readAnonId } from "@/lib/anon";
import { sendEmail } from "@/providers/email";
import { renderEmail } from "@/server/notifications/email-layout";
import { trackEvent } from "@/server/analytics/track";
import { buildFreeChecklist } from "./service";
import { renderFreeChecklistPdf } from "./pdf";

type Fail = { ok: false; error: "invalid" | "rateLimited" | "consent" | "sendFailed" };
const localeSchema = z.enum(["ru", "uk", "en", "de"]).catch("en");

/** Preview: the real rules engine on the answers; nothing is stored except the analytics event. */
export async function previewFreeChecklistAction(raw: unknown, rawLocale: string) {
  const locale = localeSchema.parse(rawLocale);
  if (!rateLimit(`free-checklist:${await clientIp()}`, 20, 60_000).ok) return { ok: false, error: "rateLimited" } satisfies Fail;
  try {
    const data = await buildFreeChecklist(raw, locale);
    await trackEvent("free_checklist_generated", { anonId: await readAnonId(), track: "A", props: { citizenship: data.input.citizenship, degree: data.input.degree, university: data.input.universityKey, items: data.items.length } });
    return { ok: true as const, ...data };
  } catch {
    return { ok: false, error: "invalid" } satisfies Fail;
  }
}

/** Email the PDF. Needs explicit consent; the address is used for this one email and not stored (D-056). */
export async function emailFreeChecklistAction(raw: unknown, rawEmail: string, consent: boolean, rawLocale: string): Promise<{ ok: true } | Fail> {
  const locale = localeSchema.parse(rawLocale);
  if (!consent) return { ok: false, error: "consent" };
  const email = z.string().trim().toLowerCase().email().max(200).safeParse(rawEmail);
  if (!email.success) return { ok: false, error: "invalid" };
  const ip = await clientIp();
  if (!rateLimit(`free-checklist-mail:${ip}`, 5, 60 * 60_000).ok || !rateLimit(`free-checklist-mail:${email.data}`, 3, 60 * 60_000).ok) return { ok: false, error: "rateLimited" };
  let data;
  try {
    data = await buildFreeChecklist(raw, locale);
  } catch {
    return { ok: false, error: "invalid" };
  }
  const pdf = await renderFreeChecklistPdf(data, locale);
  const t = await getTranslations({ locale, namespace: "freeChecklist" });
  const tc = await getTranslations({ locale, namespace: "compliance" });
  const res = await sendEmail({
    to: email.data,
    attachments: [{ filename: "checklist.pdf", content: pdf, contentType: "application/pdf" }],
    ...renderEmail({ subject: t("emailSubject"), heading: t("emailHeading"), paragraphs: [t("emailBody", { university: data.university })], footer: tc("guidanceNote") }),
  });
  if (!res.id && process.env.NODE_ENV === "production") return { ok: false, error: "sendFailed" };
  return { ok: true };
}
