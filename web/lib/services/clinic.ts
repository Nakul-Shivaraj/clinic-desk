// Public clinic facts. Exact database values, never guessed (no RAG for these).
import { asc } from "drizzle-orm";
import { clinic, clinicHours } from "@/db/schema";
import { db } from "@/lib/db";
import { notFound } from "@/lib/errors";
import type { WeeklyWindow } from "@/lib/hours-text";
import { parseTime } from "@/lib/time";
import { listDoctorsWithHours } from "@/lib/services/admin";

export async function getClinicInfo() {
  const [[info], hours, doctors] = await Promise.all([
    db.select().from(clinic).limit(1),
    db.select().from(clinicHours).orderBy(asc(clinicHours.weekday)),
    listDoctorsWithHours(),
  ]);
  if (!info) throw notFound("Clinic not set up yet. Run the seed script.");
  return {
    name: info.name,
    address: info.address,
    phone: info.phone,
    timezone: info.timezone,
    hours: hours.map<WeeklyWindow>((h) => ({
      weekday: h.weekday,
      window: { start: parseTime(h.opensAt), end: parseTime(h.closesAt) },
    })),
    doctors: doctors.map((d) => ({
      id: d.id,
      name: d.name,
      specialty: d.specialty,
      feeInr: d.feeInr,
      slotMinutes: d.slotMinutes,
      hours: d.hours,
    })),
  };
}

// The board is cached for 30 seconds per server instance (it's on every home page visit);
// a booking, move or cancel on this instance clears it straight away.
let boardCache: { key: string; at: number; value: Awaited<ReturnType<typeof computeBoard>> } | null = null;
const BOARD_TTL_MS = 30_000;

export function clearBoardCache() {
  boardCache = null;
}

/** For the home page board: each doctor's next free time (today) or next free day. */
export async function nextFreeTimes(info?: Awaited<ReturnType<typeof getClinicInfo>>, now = new Date()) {
  const { todayLocal } = await import("@/lib/time");
  const key = todayLocal(now);
  if (boardCache && boardCache.key === key && now.getTime() - boardCache.at < BOARD_TTL_MS) return boardCache.value;
  const value = await computeBoard(info ?? (await getClinicInfo()), now);
  boardCache = { key, at: now.getTime(), value };
  return value;
}

async function computeBoard(info: Awaited<ReturnType<typeof getClinicInfo>>, now: Date) {
  const { firstOpenSlots } = await import("@/lib/services/booking");
  const { formatClock, localDateOf, todayLocal, weekdayOf, WEEKDAY_NAMES } = await import("@/lib/time");
  const today = todayLocal(now);
  const first = await firstOpenSlots(now);
  return info.doctors.map((d) => {
    const slot = first.get(d.id) ?? null;
    const date = slot ? localDateOf(slot.startsAt) : null;
    const isToday = date === today;
    return {
      id: d.id, name: d.name, specialty: d.specialty, feeInr: d.feeInr,
      label: !slot ? "Fully booked" : isToday ? "Next free today" : "Next free",
      value: !slot ? "None" : isToday ? formatClock(slot.startsAt) : `${WEEKDAY_NAMES[weekdayOf(date!)]} ${Number(date!.slice(8))}`,
      today: isToday,
    };
  });
}

/** Public FAQ page: the active answers the chat also uses. */
export async function listPublicFaqs() {
  const { faqs } = await import("@/db/schema");
  const { asc, eq } = await import("drizzle-orm");
  return db.select({ id: faqs.id, question: faqs.question, answer: faqs.answer }).from(faqs).where(eq(faqs.active, true)).orderBy(asc(faqs.id));
}
