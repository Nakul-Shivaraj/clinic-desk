// Fills the database with fresh FAKE demo data, relative to today.
// Used by `npm run db:seed` and by the daily reset (app/api/cron/reset-demo).
import { scheduleExceptions } from "@/db/schema";
import { resetDatabase, seedBase } from "@/db/seed-data";
import { db } from "@/lib/db";
import { bookAppointment, findOpenSlots } from "@/lib/services/booking";
import { createCallback } from "@/lib/services/callbacks";
import { addDays, todayLocal, weekdayOf } from "@/lib/time";

const PATIENTS = [
  ["Ravi Kumar", "9000000101"], ["Lakshmi Narayan", "9000000102"], ["Arjun Hegde", "9000000103"],
  ["Priya Menon", "9000000104"], ["Suresh Gowda", "9000000105"], ["Fatima Khan", "9000000106"],
  ["Deepa Nair", "9000000107"], ["Rahul Joshi", "9000000108"],
];

export async function seedDemo(password: string, now = new Date()) {
  await resetDatabase(db);
  const { doctors } = await seedBase(db, password);

  let p = 0;
  const nextPatient = () => PATIENTS[p++ % PATIENTS.length];
  const book = async (doctorId: number, startsAt: Date) => {
    const [name, phone] = nextPatient();
    await bookAppointment({ doctorId, startsAt, patientName: name, patientPhone: phone }, { now, source: "staff" });
  };

  // A few bookings over the next 4 days, through the real booking rules.
  const today = todayLocal(now);
  let count = 0;
  for (let d = 0; d < 4; d++) {
    const date = addDays(today, d);
    for (const doc of Object.values(doctors)) {
      const slots = await findOpenSlots(doc.id, date, now);
      for (const slot of slots.filter((_, i) => i % 3 === 0).slice(0, 3)) {
        await book(doc.id, slot.startsAt);
        count++;
      }
    }
  }

  // Dr. Meera goes on leave on a day she already has bookings -> shows as "flagged".
  let leaveDay = addDays(today, 1);
  while (![2, 4].includes(weekdayOf(leaveDay))) leaveDay = addDays(leaveDay, 1);
  for (const slot of (await findOpenSlots(doctors.meera.id, leaveDay, now)).slice(0, 2)) {
    await book(doctors.meera.id, slot.startsAt);
    count++;
  }
  await db.insert(scheduleExceptions).values([
    { date: leaveDay, doctorId: doctors.meera.id, kind: "closed", note: "Conference" },
    { date: "2027-01-26", doctorId: null, kind: "closed", note: "Republic Day" },
  ]);

  await createCallback({
    patientName: "Anand Rao", patientPhone: "+91 90000 00201", source: "chat",
    reason: "Asked a question about a medicine. Told to ask the doctor; wants a call-back.",
  });
  await createCallback({
    patientName: "Sneha Kulkarni", patientPhone: "090000 00202", source: "button",
    reason: "Wants to know if there is parking near the clinic.",
  });

  return { bookings: count };
}
