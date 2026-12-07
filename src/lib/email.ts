import "server-only";
import { env } from "@/lib/env";
import { prisma } from "@/lib/db";

type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
  text?: string;
  userId?: string;
};

const BRAND = {
  dark: "#0b3b36",
  accent: "#f97316",
  turquoise: "#14b8a6",
  sand: "#f6f5f1",
};

export function emailLayout(params: {
  locale: string;
  heading: string;
  body: string;
  ctaLabel?: string;
  ctaUrl?: string;
  footnote?: string;
}): string {
  const dir = "ltr";
  return `<!doctype html>
<html lang="${params.locale}" dir="${dir}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(params.heading)}</title></head>
<body style="margin:0;padding:0;background:${BRAND.sand};font-family:'Helvetica Neue',Arial,sans-serif;color:#1f2933;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.sand};padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e4e7eb;border-radius:12px;overflow:hidden;">
        <tr><td style="background:${BRAND.dark};padding:20px 28px;">
          <span style="color:#ffffff;font-size:20px;font-weight:700;letter-spacing:-0.02em;">Guide<span style="color:${BRAND.turquoise};">Hub</span></span>
        </td></tr>
        <tr><td style="padding:28px;">
          <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:${BRAND.dark};">${escapeHtml(params.heading)}</h1>
          <div style="font-size:15px;line-height:1.6;color:#3e4c59;">${params.body}</div>
          ${
            params.ctaUrl && params.ctaLabel
              ? `<p style="margin:28px 0 8px;"><a href="${params.ctaUrl}" style="display:inline-block;background:${BRAND.accent};color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:600;font-size:15px;">${escapeHtml(params.ctaLabel)}</a></p>
                 <p style="font-size:12px;color:#7b8794;word-break:break-all;">${escapeHtml(params.ctaUrl)}</p>`
              : ""
          }
        </td></tr>
        <tr><td style="padding:18px 28px;background:#f9fafb;border-top:1px solid #e4e7eb;font-size:12px;color:#7b8794;">
          GuideHub.fi — ${escapeHtml(params.footnote ?? "The B2B marketplace for professional tour guides and travel agencies.")}
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Send an email through Resend when configured. Without a key every message is
 * written to EmailOutbox and logged, so development never sends real mail.
 */
export async function sendEmail(input: SendEmailInput): Promise<{ delivered: boolean }> {
  const record = await prisma.emailOutbox.create({
    data: {
      to: input.to,
      subject: input.subject,
      html: input.html,
      text: input.text ?? null,
      userId: input.userId ?? null,
    },
  });

  if (!env.resendApiKey) {
    console.info(`[email:dev] to=${input.to} subject="${input.subject}" (stored in EmailOutbox ${record.id})`);
    return { delivered: false };
  }

  // Retry transient failures (network, 429, 5xx). Permanent 4xx responses stop
  // immediately; every attempt is recorded on the outbox row.
  const MAX_ATTEMPTS = 3;
  let lastError = "unknown";

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: env.emailFrom,
          to: [input.to],
          subject: input.subject,
          html: input.html,
          text: input.text,
        }),
      });
      if (response.ok) {
        await prisma.emailOutbox.update({ where: { id: record.id }, data: { sentAt: new Date() } });
        return { delivered: true };
      }
      lastError = (await response.text()).slice(0, 500) || `HTTP ${response.status}`;
      if (response.status < 500 && response.status !== 429) break;
    } catch (error) {
      lastError = error instanceof Error ? error.message.slice(0, 500) : "unknown";
    }

    if (attempt < MAX_ATTEMPTS) {
      await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
    }
  }

  await prisma.emailOutbox.update({ where: { id: record.id }, data: { error: lastError } });
  console.error(`[email] delivery failed to=${input.to} outbox=${record.id}: ${lastError}`);
  return { delivered: false };
}
