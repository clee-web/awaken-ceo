import "server-only";

/**
 * Transactional email through Resend's HTTPS API (no SDK dependency).
 * When RESEND_API_KEY or EMAIL_FROM is missing, sends fail honestly and the
 * caller decides the fallback — nothing is ever reported as delivered.
 */

const ENDPOINT = "https://api.resend.com/emails";

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

export type EmailInput = { to: string; subject: string; text: string; html?: string };

export async function sendEmail(input: EmailInput): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  if (!emailConfigured()) return { ok: false, error: "Email is not configured (set RESEND_API_KEY and EMAIL_FROM)." };
  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM,
        to: [input.to],
        subject: input.subject,
        text: input.text,
        html: input.html,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const json = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok) return { ok: false, error: `Resend rejected the email: ${json.message ?? `HTTP ${res.status}`}` };
    return { ok: true, id: json.id ?? "sent" };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Email request failed" };
  }
}

export function verificationEmail(name: string, verifyUrl: string): { subject: string; text: string; html: string } {
  const subject = "Verify your Awaken account";
  const text = [
    `Hi ${name},`,
    "",
    "Confirm your email address to finish setting up your Awaken Traffic & SEO workspace:",
    verifyUrl,
    "",
    "The link can only be used once. If you did not create this account, you can ignore this email.",
    "",
    "— Awaken Technology",
  ].join("\n");
  const html = `<!doctype html>
<html><body style="margin:0;background:#080D19;padding:32px 16px;font-family:Segoe UI,Arial,sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
    <table role="presentation" width="480" cellpadding="0" cellspacing="0" style="background:#0E1526;border:1px solid #1D2940;border-radius:12px">
      <tr><td style="padding:28px 32px">
        <div style="font-size:11px;letter-spacing:3px;color:#8B99B5">AWAKEN TRAFFIC &amp; SEO</div>
        <h1 style="margin:12px 0 8px;font-size:20px;color:#F2F6FF">Verify your email</h1>
        <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#C3CCDD">Hi ${escapeHtml(name)}, confirm your address to finish setting up your workspace.</p>
        <a href="${verifyUrl}" style="display:inline-block;background:#7865F5;color:#fff;text-decoration:none;font-size:14px;font-weight:600;padding:11px 20px;border-radius:8px">Verify email address</a>
        <p style="margin:20px 0 0;font-size:12px;line-height:1.6;color:#8B99B5">Or paste this link into your browser:<br><span style="color:#398BFF;word-break:break-all">${verifyUrl}</span></p>
        <p style="margin:16px 0 0;font-size:12px;color:#8B99B5">If you did not create this account, ignore this email.</p>
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`;
  return { subject, text, html };
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
