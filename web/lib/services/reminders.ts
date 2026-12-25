// Reminder emails the evening before a visit (run by the daily cron).
import { and, eq, gte, isNotNull, isNull, lt } from "drizzle-orm";
import { appointments, doctors } from "@/db/schema";
import { formatBookingCode } from "@/lib/code";
import { db } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { addDays, formatClock, formatDate, localToUtc, todayLocal } from "@/lib/time";

export async function sendTomorrowReminders(now = new Date()) {
  const tomorrow = addDays(todayLocal(now), 1);
  const due = await db
    .select({ id: appointments.id, email: appointments.patientEmail, name: appointments.patientName,
              code: appointments.bookingCode, startsAt: appointments.startsAt, doctor: doctors.name })
    .from(appointments)
    .innerJoin(doctors, eq(appointments.doctorId, doctors.id))
    .where(and(
      eq(appointments.status, "booked"),
      isNotNull(appointments.patientEmail),
      isNull(appointments.remindedAt),
      gte(appointments.startsAt, localToUtc(tomorrow, 0)),
      lt(appointments.startsAt, localToUtc(tomorrow, 24 * 60)),
    ));

  let sent = 0;
  for (const a of due) {
    try {
      await sendEmail({
        to: a.email!,
        subject: `Reminder: ${a.doctor} tomorrow at ${formatClock(a.startsAt)}`,
        text: `Hi ${a.name},\n\nA reminder of your visit to ${a.doctor} tomorrow, ${formatDate(tomorrow)}, at ${formatClock(a.startsAt)}.\nPlease come 10 minutes early. Booking code: ${formatBookingCode(a.code)}\n\nCan’t make it? Cancel or change it on our website with your booking code and mobile number, so someone else can have the slot.\n\nSunrise Family Clinic`,
      });
      await db.update(appointments).set({ remindedAt: now }).where(eq(appointments.id, a.id));
      sent++;
    } catch (e) {
      console.error("Reminder failed for appointment", a.id, e); // next run tries again
    }
  }
  return { due: due.length, sent };
}
