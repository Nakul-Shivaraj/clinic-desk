// Fixed-window rate limits stored in Postgres (no extra service needed).
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";

export type Limit = { key: string; max: number; windowSeconds: number };

/** Counts one hit for each limit; throws 429 if any is over. */
export async function rateLimit(limits: Limit[], now = new Date()): Promise<void> {
  for (const l of limits) {
    const windowMs = l.windowSeconds * 1000;
    const windowStart = new Date(Math.floor(now.getTime() / windowMs) * windowMs);
    const { rows } = await db.execute<{ count: number }>(sql`
      insert into rate_limits (key, window_start, count) values (${l.key}, ${windowStart}, 1)
      on conflict (key, window_start) do update set count = rate_limits.count + 1
      returning count`);
    if (Number(rows[0].count) > l.max) {
      throw new AppError(429, "Too many tries. Please wait a few minutes and try again.", "rate_limited");
    }
  }
}

/** Old windows are useless after a day; the daily cron clears them. */
export async function clearOldRateLimits(now = new Date()) {
  await db.execute(sql`delete from rate_limits where window_start < ${new Date(now.getTime() - 86_400_000)}`);
}

/** The visitor's IP as Vercel reports it (first in x-forwarded-for). */
export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  return (fwd?.split(",")[0] || req.headers.get("x-real-ip") || "unknown").trim();
}
