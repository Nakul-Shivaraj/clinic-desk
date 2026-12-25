// Daily at 7 pm India time (Vercel Cron, see vercel.json): reminder emails for
// tomorrow's visits, and clearing old rate-limit counters.
import { timingSafeEqual } from "node:crypto";
import { clearOldRateLimits } from "@/lib/rate-limit";
import { sendTomorrowReminders } from "@/lib/services/reminders";

export const maxDuration = 60;

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function GET(req: Request) {
  if (!authorized(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const result = await sendTomorrowReminders();
  await clearOldRateLimits();
  return Response.json({ ok: true, ...result });
}
