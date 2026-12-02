const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export type EmailContent = {
  subject: string;
  heading: string;
  paragraphs: string[];
  cta?: { label: string; url: string };
  footer: string;
};

/** Plain, simple HTML email (inline styles only). */
export function renderEmail(c: EmailContent) {
  const html = `<!doctype html><html><body style="margin:0;background:#f6f7f9;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#111827">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px">
<table width="560" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:8px;padding:32px;max-width:100%">
<tr><td><div style="font-weight:600;color:#1d4ed8;margin-bottom:16px">Study Austria</div>
<h1 style="font-size:20px;margin:0 0 16px">${esc(c.heading)}</h1>
${c.paragraphs.map((p) => `<p style="font-size:15px;line-height:1.5;margin:0 0 12px">${esc(p)}</p>`).join("")}
${c.cta ? `<p style="margin:24px 0"><a href="${esc(c.cta.url)}" style="background:#1d4ed8;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;display:inline-block">${esc(c.cta.label)}</a></p><p style="font-size:12px;color:#6b7280;word-break:break-all">${esc(c.cta.url)}</p>` : ""}
<hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0"/>
<p style="font-size:12px;color:#6b7280;line-height:1.5">${esc(c.footer)}</p>
</td></tr></table></td></tr></table></body></html>`;
  const text = [c.heading, "", ...c.paragraphs, "", c.cta ? `${c.cta.label}: ${c.cta.url}` : "", "", c.footer]
    .filter((l) => l !== undefined)
    .join("\n");
  return { subject: c.subject, html, text };
}
