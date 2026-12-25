// Numbers for the staff Analytics page. Everything is counted in clinic time (India).
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { BOOKING_STAFF, requireRole, type SessionUser } from "@/lib/roles";
import { addDays, todayLocal } from "@/lib/time";

const TZ = "Asia/Kolkata";
export const DAYS = 14;

type Row = Record<string, unknown>;
const rows = async <T extends Row>(q: ReturnType<typeof sql>) => (await db.execute<T>(q)).rows;

export async function getAnalytics(user: SessionUser, now = new Date()) {
  requireRole(user, BOOKING_STAFF);
  const today = todayLocal(now);
  const from = addDays(today, -(DAYS - 1));
  const days = Array.from({ length: DAYS }, (_, i) => addDays(from, i));

  const made = await rows<{ day: string; source: string; n: number }>(sql`
    select to_char((created_at at time zone ${TZ})::date, 'YYYY-MM-DD') as day, source, count(*)::int as n
    from appointments where (created_at at time zone ${TZ})::date >= ${from}::date
    group by 1, 2`);
  const perDay = days.map((day) => {
    const forDay = made.filter((r) => r.day === day);
    const by = (s: string) => forDay.find((r) => r.source === s)?.n ?? 0;
    return { day, button: by("button"), chat: by("chat"), staff: by("staff") };
  });
  const totals = { button: 0, chat: 0, staff: 0 };
  for (const d of perDay) for (const k of ["button", "chat", "staff"] as const) totals[k] += d[k];
  const totalMade = totals.button + totals.chat + totals.staff;

  const [cancel] = await rows<{ cancelled: number; all: number }>(sql`
    select count(*) filter (where status = 'cancelled')::int as cancelled, count(*)::int as all
    from appointments where (starts_at at time zone ${TZ})::date between ${from}::date and ${today}::date`);

  const upcoming = await rows<{ name: string; n: number }>(sql`
    select d.name, count(a.id)::int as n from doctors d
    left join appointments a on a.doctor_id = d.id and a.status = 'booked'
      and (a.starts_at at time zone ${TZ})::date between ${today}::date and ${addDays(today, 6)}::date
    where d.active group by d.id, d.name order by d.id`);

  const callbacks = await rows<{ category: string | null; status: string; n: number }>(sql`
    select category, status, count(*)::int as n from callbacks
    where (created_at at time zone ${TZ})::date >= ${from}::date group by 1, 2`);

  // Written by the AI service (agent schema). Missing until the chat has run once.
  const [{ exists }] = await rows<{ exists: boolean }>(sql`select to_regclass('agent.chat_turns') is not null as exists`);
  const chat = exists
    ? await rows<{ source: string; n: number }>(sql`
        select source, count(*)::int as n from agent.chat_turns
        where (created_at at time zone ${TZ})::date >= ${from}::date group by 1`)
    : [];
  const chatTotal = chat.reduce((s, r) => s + r.n, 0);

  return {
    days: perDay,
    totals: { ...totals, all: totalMade },
    cancelRate: cancel.all ? cancel.cancelled / cancel.all : 0,
    visitsInPeriod: cancel.all,
    upcoming,
    callbacks: {
      open: callbacks.filter((c) => c.status === "open").reduce((s, c) => s + c.n, 0),
      byCategory: Object.entries(
        callbacks.reduce<Record<string, number>>((acc, c) => ({ ...acc, [c.category ?? "other"]: (acc[c.category ?? "other"] ?? 0) + c.n }), {}),
      ).sort((a, b) => b[1] - a[1]),
    },
    chat: {
      total: chatTotal,
      router: chat.find((r) => r.source === "router")?.n ?? 0,
      ai: chat.find((r) => r.source === "ai")?.n ?? 0,
      system: chat.find((r) => r.source === "system")?.n ?? 0,
    },
  };
}
