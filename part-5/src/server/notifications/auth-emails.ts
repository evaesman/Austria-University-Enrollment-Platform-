import { sendEmail } from "@/providers/email";
import { renderEmail } from "./email-layout";
import { emailStrings, type EmailLocale } from "./email-strings";
import { db } from "@/lib/db";

async function localeFor(email: string): Promise<EmailLocale> {
  const u = await db.user.findUnique({ where: { email: email.toLowerCase() }, select: { locale: true } });
  return (u?.locale as EmailLocale) ?? "en";
}

export async function sendMagicLinkEmail(email: string, url: string) {
  const l = await localeFor(email);
  const s = emailStrings[l];
  await sendEmail({
    to: email,
    ...renderEmail({ subject: s.magicSubject, heading: s.magicHeading, paragraphs: [s.magicBody], cta: { label: s.magicCta, url }, footer: s.footer }),
  });
}

export async function sendPasswordResetEmail(email: string, url: string) {
  const l = await localeFor(email);
  const s = emailStrings[l];
  await sendEmail({
    to: email,
    ...renderEmail({ subject: s.resetSubject, heading: s.resetHeading, paragraphs: [s.resetBody], cta: { label: s.resetCta, url }, footer: s.footer }),
  });
}

export async function sendVerifyEmail(email: string, url: string) {
  const l = await localeFor(email);
  const s = emailStrings[l];
  await sendEmail({
    to: email,
    ...renderEmail({ subject: s.verifySubject, heading: s.verifyHeading, paragraphs: [s.verifyBody], cta: { label: s.verifyCta, url }, footer: s.footer }),
  });
}

export async function sendStaffInviteEmail(email: string, url: string) {
  const l = await localeFor(email);
  const s = emailStrings[l];
  await sendEmail({
    to: email,
    ...renderEmail({ subject: s.inviteSubject, heading: s.inviteHeading, paragraphs: [s.inviteBody], cta: { label: s.inviteCta, url }, footer: s.footer }),
  });
}
