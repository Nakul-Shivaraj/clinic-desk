// Staff-side views of bookings. Role checks happen HERE, not in the UI.
import { and, asc, eq, gt, gte, lt } from "drizzle-orm";
import { appointments, doctors } from "@/db/schema";
import { db } from "@/lib/db";
import { conflict, forbidden, notFound } from "@/lib/errors";
import { BOOKING_STAFF, requireRole, type SessionUser } from "@/lib/roles";
import { dayRulesFor, effectiveWindows, fitsWindows, MAX_DAYS_AHEAD } from "@/lib/slots";
import { addDays, localDateOf, localMinutesOf, localToUtc, todayLocal } from "@/lib/time";
import { loadScheduleData } from "@/lib/services/schedule-rules";

const appointmentView = {
  id: appointments.id,
  bookingCode: appointments.bookingCode,
  doctorId: appointments.doctorId,
  doctorName: doctors.name,
  patientName: appointments.patientName,
  patientPhone: appointments.patientPhone,
  startsAt: appointments.startsAt,
  endsAt: appointments.endsAt,
  status: appointments.status,
  source: appointments.source,
};

/**
 * Bookings for one local date.
 * - admin / receptionist: everyone, or one doctor if doctorId is given
 * - doctor: ONLY their own; asking for another doctor is a 403
 */
export async function listAppointmentsForDay(
  user: SessionUser,
  opts: { date: string; doctorId?: number },
) {
  let doctorId = opts.doctorId;
  if (user.role === "doctor") {
    if (doctorId !== undefined && doctorId !== user.doctorId)
      throw forbidden("Doctors can only see their own schedule.");
    doctorId = user.doctorId!;
  }

  const filters = [
    gte(appointments.startsAt, localToUtc(opts.date, 0)),
    lt(appointments.startsAt, localToUtc(opts.date, 24 * 60)),
  ];
  if (doctorId !== undefined) filters.push(eq(appointments.doctorId, doctorId));

  return db
    .select(appointmentView)
    .from(appointments)
    .innerJoin(doctors, eq(appointments.doctorId, doctors.id))
    .where(and(...filters))
    .orderBy(asc(appointments.startsAt), asc(doctors.name));
}

export async function staffCancelAppointment(user: SessionUser, id: number, now = new Date()) {
  requireRole(user, BOOKING_STAFF);
  const [row] = await db
    .update(appointments)
    .set({ status: "cancelled", cancelledAt: now, updatedAt: now })
    .where(and(eq(appointments.id, id), eq(appointments.status, "booked")))
    .returning();
  if (!row) {
    const [exists] = await db.select().from(appointments).where(eq(appointments.id, id));
    throw exists ? conflict("This booking is already cancelled.") : notFound("Booking not found.");
  }
  return row;
}

/**
 * Upcoming active bookings that no longer fit the schedule (leave, closure,
 * changed hours). They are NOT cancelled automatically; staff call the patient.
 */
export async function listFlaggedAppointments(user: SessionUser, now = new Date()) {
  requireRole(user, BOOKING_STAFF);
  const from = todayLocal(now);
  const to = addDays(from, MAX_DAYS_AHEAD + 1);
  const [rows, data] = await Promise.all([
    db
      .select(appointmentView)
      .from(appointments)
      .innerJoin(doctors, eq(appointments.doctorId, doctors.id))
      .where(and(eq(appointments.status, "booked"), gt(appointments.startsAt, now)))
      .orderBy(asc(appointments.startsAt)),
    loadScheduleData(from, to),
  ]);

  return rows.filter((a) => {
    const date = localDateOf(a.startsAt);
    const windows = effectiveWindows(dayRulesFor(date, a.doctorId, data));
    const start = localMinutesOf(a.startsAt);
    const end = start + Math.round((a.endsAt.getTime() - a.startsAt.getTime()) / 60_000);
    return !fitsWindows(windows, start, end);
  });
}

/** Reception books for a patient on the phone or at the desk (no email code needed). */
export async function staffBookAppointment(
  user: SessionUser,
  input: { doctorId: number; startsAt: Date; patientName: string; patientPhone: string; patientEmail?: string },
  now = new Date(),
) {
  requireRole(user, BOOKING_STAFF);
  const { bookAppointment, publicBookingView } = await import("@/lib/services/booking");
  const appt = await bookAppointment(input, { now, source: "staff" });
  return publicBookingView(appt.id);
}
