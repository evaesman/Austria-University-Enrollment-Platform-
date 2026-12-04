import nodemailer from "nodemailer";

export type EmailAttachment = { filename: string; content: Buffer | string; contentType?: string };
export type EmailMessage = { to: string; subject: string; html: string; text: string; attachments?: EmailAttachment[] };

export interface EmailProvider {
  name: string;
  send(msg: EmailMessage): Promise<{ id?: string }>;
}

const FROM = () => process.env.EMAIL_FROM || "Study Austria <no-reply@example.eu>";

class ResendEmailProvider implements EmailProvider {
  name = "resend";
  async send(msg: EmailMessage) {
    const { Resend } = await import("resend");
    const resend = new Resend(process.env.RESEND_API_KEY);
    const res = await resend.emails.send({
      from: FROM(),
      to: msg.to,
      subject: msg.subject,
      html: msg.html,
      text: msg.text,
      attachments: msg.attachments?.map((a) => ({
        filename: a.filename,
        content: typeof a.content === "string" ? Buffer.from(a.content) : a.content,
      })),
    });
    if (res.error) throw new Error(`Resend error: ${res.error.message}`);
    return { id: res.data?.id };
  }
}

class SmtpEmailProvider implements EmailProvider {
  name = "smtp";
  private transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST || "localhost",
    port: Number(process.env.SMTP_PORT || 1025),
    secure: false,
    ignoreTLS: true,
  });
  async send(msg: EmailMessage) {
    const info = await this.transport.sendMail({
      from: FROM(),
      to: msg.to,
      subject: msg.subject,
      html: msg.html,
      text: msg.text,
      attachments: msg.attachments,
    });
    return { id: info.messageId };
  }
}

/** No mail server (hosted demo): log the message instead of sending it. */
class LogEmailProvider implements EmailProvider {
  name = "log";
  async send(msg: EmailMessage) {
    console.info(`[email:log] to=${msg.to} subject=${JSON.stringify(msg.subject)}`);
    return {};
  }
}

let provider: EmailProvider | null = null;

export function getEmailProvider(): EmailProvider {
  if (!provider) {
    // Resend if keyed; SMTP if a host is set (Mailpit locally); on Vercel with neither, log only.
    const kind = process.env.EMAIL_PROVIDER || (process.env.RESEND_API_KEY ? "resend" : process.env.SMTP_HOST || !process.env.VERCEL ? "smtp" : "log");
    provider = kind === "resend" ? new ResendEmailProvider() : kind === "log" ? new LogEmailProvider() : new SmtpEmailProvider();
  }
  return provider;
}

/** Send, never throw: email failures are logged, not fatal to the user action. */
export async function sendEmail(msg: EmailMessage) {
  try {
    return await getEmailProvider().send(msg);
  } catch (err) {
    console.error("[email] send failed", err);
    return {};
  }
}
