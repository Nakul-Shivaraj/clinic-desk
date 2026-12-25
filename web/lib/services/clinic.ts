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

/** For the home page board: each doctor's next free time (today) or next free day. */
export async function nextFreeTimes(now = new Date()) {
  const { findOpenDays, findOpenSlots } = await import("@/lib/services/booking");
  const { formatClock, todayLocal, weekdayOf, WEEKDAY_NAMES } = await import("@/lib/time");
  const info = await getClinicInfo();
  const today = todayLocal(now);
  return Promise.all(
    info.doctors.map(async (d) => {
      const days = await findOpenDays(d.id, now);
      let label = "Fully booked";
      let value = "None";
      let today_ = false;
      if (days.length && days[0].date === today) {
        const [first] = await findOpenSlots(d.id, today, now);
        label = "Next free today";
        value = formatClock(first.startsAt);
        today_ = true;
      } else if (days.length) {
        label = "Next free";
        value = `${WEEKDAY_NAMES[weekdayOf(days[0].date)]} ${Number(days[0].date.slice(8))}`;
      }
      return { id: d.id, name: d.name, specialty: d.specialty, feeInr: d.feeInr, label, value, today: today_ };
    }),
  );
}

/** Public FAQ page: the active answers the chat also uses. */
export async function listPublicFaqs() {
  const { faqs } = await import("@/db/schema");
  const { asc, eq } = await import("drizzle-orm");
  return db.select({ id: faqs.id, question: faqs.question, answer: faqs.answer }).from(faqs).where(eq(faqs.active, true)).orderBy(asc(faqs.id));
}
