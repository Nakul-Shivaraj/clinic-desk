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
