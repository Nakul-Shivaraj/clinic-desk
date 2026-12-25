// Sends email through Brevo's free API (300 emails/day). Set BREVO_API_KEY and
// EMAIL_FROM (a sender address you verified in Brevo).
// EMAIL_DEV_MODE=true (local and tests only): nothing is sent; emails are logged
// and kept in `sentEmails` so tests and the screen can show the code.
import { AppError } from "@/lib/errors";

export type Email = { to: string; subject: string; text: string; html?: string };

export const sentEmails: Email[] = []; // dev mode only

export function emailDevMode(): boolean {
  return process.env.EMAIL_DEV_MODE === "true";
}

export async function sendEmail(email: Email): Promise<void> {
  if (emailDevMode()) {
    sentEmails.push(email);
    if (sentEmails.length > 50) sentEmails.shift();
    console.log(`[dev email] to ${email.to}: ${email.subject}`);
    return;
  }
  const key = process.env.BREVO_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) throw new AppError(503, "Email isn’t set up yet. Please book with the clinic by phone.", "email_off");

  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": key, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { name: "Sunrise Family Clinic", email: from },
      to: [{ email: email.to }],
      subject: email.subject,
      textContent: email.text,
      htmlContent: email.html ?? `<p>${escapeHtml(email.text).replace(/\n/g, "<br>")}</p>`,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    console.error("Brevo send failed", res.status, (await res.text()).slice(0, 300));
    throw new AppError(502, "We couldn’t send the email right now. Please try again in a minute.", "email_failed");
  }
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** "asha.rao@gmail.com" -> "as***@gmail.com" (safe to show on screen or in chat) */
export function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  return `${user.slice(0, 2)}***@${domain}`;
}

export function normalizeEmail(input: string): string | null {
  const e = input.trim().toLowerCase();
  return /^[^\s@]{1,64}@[^\s@]+\.[a-z]{2,}$/.test(e) && e.length <= 200 ? e : null;
}
