// Daily demo reset (Vercel Cron, see vercel.json). Vercel sends
// "Authorization: Bearer <CRON_SECRET>". Without CRON_SECRET set, this is disabled.
import { timingSafeEqual } from "node:crypto";
import { seedDemo } from "@/db/demo";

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
  const { bookings } = await seedDemo(process.env.SEED_PASSWORD || "sunrise-demo-123");
  return Response.json({ ok: true, bookings });
}
