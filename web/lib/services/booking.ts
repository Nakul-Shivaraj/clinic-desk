// THE place for booking rules. Button flow, staff dashboard and (later) the
// AI agent all go through these functions via the Next.js API.
import { and, count, eq, gt, lt, sql } from "drizzle-orm";
import { appointments, doctors } from "@/db/schema";
import { db, pgErrorCode, PG_EXCLUSION_VIOLATION, PG_UNIQUE_VIOLATION } from "@/lib/db";
import { formatBookingCode, generateBookingCode, normalizeBookingCode } from "@/lib/code";
import { badRequest, conflict, notFound } from "@/lib/errors";
import { normalizeIndianMobile } from "@/lib/phone";
import { buildSlots, dayRulesFor, effectiveWindows, MAX_DAYS_AHEAD, type Slot } from "@/lib/slots";
import { addDays, formatClock, formatDate, isValidDate, localDateOf, localToUtc, todayLocal } from "@/lib/time";
import { loadScheduleData } from "@/lib/services/schedule-rules";
import { checkEmailCode, markCodeUsed } from "@/lib/services/verification";
import { normalizeEmail, sendEmail } from "@/lib/email";

const clearBoard = () => import("@/lib/services/clinic").then((m) => m.clearBoardCache()).catch(() => {});

type Source = "button" | "chat" | "staff";

/** Patients (buttons or chat) can hold at most this many upcoming bookings per phone. Staff are not limited. */
export const MAX_UPCOMING_PER_PHONE = 3;

const SLOT_TAKEN = "Sorry, that time was just taken. Please pick another slot.";
const NOT_OFFERED = "That time isn't an open slot. Please pick from the list of open slots.";
const NO_MATCH = "No booking found with that code and phone number.";
const TOO_MANY = `This phone number already has ${MAX_UPCOMING_PER_PHONE} upcoming bookings. Please cancel one first, or call the clinic.`;

async function getDoctor(doctorId: number) {
  const [doc] = await db.select().from(doctors).where(eq(doctors.id, doctorId));
  if (!doc) throw notFound("Doctor not found.");
  return doc;
}

/** Open slots per local date, for every date in [from, to]. Loads everything in 4 queries. */
async function openSlotsByDay(doctorId: number, from: string, to: string, now: Date) {
  const doc = await getDoctor(doctorId);
  const result = new Map<string, Slot[]>();
  if (!doc.active) return result;

  const [data, booked] = await Promise.all([
    loadScheduleData(from, to),
    db
      .select({ startsAt: appointments.startsAt, endsAt: appointments.endsAt })
      .from(appointments)
      .where(
        and(
          eq(appointments.doctorId, doctorId),
          eq(appointments.status, "booked"),
          lt(appointments.startsAt, localToUtc(to, 24 * 60)),
          gt(appointments.endsAt, localToUtc(from, 0)),
        ),
      ),
  ]);

  for (let date = from; date <= to; date = addDays(date, 1)) {
    const windows = effectiveWindows(dayRulesFor(date, doctorId, data));
    result.set(date, buildSlots({ date, slotMinutes: doc.slotMinutes, windows, booked, now }));
  }
  return result;
}

/** Open slots for one doctor on one local date. Never returns past or >30-day slots. */
export async function findOpenSlots(doctorId: number, date: string, now = new Date()): Promise<Slot[]> {
  if (!isValidDate(date)) throw badRequest("Date must look like 2026-12-21.");
  return (await openSlotsByDay(doctorId, date, date, now)).get(date) ?? [];
}

/** Days in the next 30 that have at least one open slot, with how many. */
export async function findOpenDays(doctorId: number, now = new Date()) {
  const today = todayLocal(now);
  const byDay = await openSlotsByDay(doctorId, today, addDays(today, MAX_DAYS_AHEAD), now);
  return [...byDay].filter(([, s]) => s.length > 0).map(([date, s]) => ({ date, openSlots: s.length }));
}

/**
 * Each active doctor's first open slot in the next 30 days, for the home page board.
 * One pass over the schedule for all doctors: 3 queries instead of about 10 per doctor.
 */
export async function firstOpenSlots(now = new Date()): Promise<Map<number, Slot | null>> {
  const today = todayLocal(now);
  const to = addDays(today, MAX_DAYS_AHEAD);
  const [docs, data, booked] = await Promise.all([
    db.select({ id: doctors.id, slotMinutes: doctors.slotMinutes }).from(doctors).where(eq(doctors.active, true)),
    loadScheduleData(today, to),
    db
      .select({ doctorId: appointments.doctorId, startsAt: appointments.startsAt, endsAt: appointments.endsAt })
      .from(appointments)
      .where(and(eq(appointments.status, "booked"), lt(appointments.startsAt, localToUtc(to, 24 * 60)), gt(appointments.endsAt, localToUtc(today, 0)))),
  ]);
  const result = new Map<number, Slot | null>();
  for (const doc of docs) {
    const mine = booked.filter((b) => b.doctorId === doc.id);
    let first: Slot | null = null;
    for (let date = today; date <= to && !first; date = addDays(date, 1)) {
      const windows = effectiveWindows(dayRulesFor(date, doc.id, data));
      first = buildSlots({ date, slotMinutes: doc.slotMinutes, windows, booked: mine, now })[0] ?? null;
    }
    result.set(doc.id, first);
  }
  return result;
}

/** The requested start must exactly match an open slot. Nothing is ever invented. */
async function requireOpenSlot(doctorId: number, startsAt: Date, now: Date): Promise<Slot> {
  if (Number.isNaN(startsAt.getTime())) throw badRequest("Invalid start time.");
  const slots = await findOpenSlots(doctorId, localDateOf(startsAt), now);
  const slot = slots.find((s) => s.startsAt.getTime() === startsAt.getTime());
  if (!slot) throw conflict(NOT_OFFERED, "slot_unavailable");
  return slot;
}

function cleanName(name: string): string {
  const n = name.trim().replace(/\s+/g, " ");
  if (n.length < 2 || n.length > 80) throw badRequest("Please enter the patient's name.");
  return n;
}

function cleanPhone(phone: string): string {
  const p = normalizeIndianMobile(phone);
  if (!p) throw badRequest("Please enter a valid 10-digit Indian mobile number.");
  return p;
}

export async function bookAppointment(
  input: {
    doctorId: number;
    startsAt: Date;
    patientName: string;
    patientPhone: string;
    patientEmail?: string;
    emailCode?: string; // patients must prove the email is theirs; staff bookings don't need it
  },
  opts: { now?: Date; source?: Source } = {},
) {
  const now = opts.now ?? new Date();
  const source = opts.source ?? "button";
  const patientName = cleanName(input.patientName);
  const patientPhone = cleanPhone(input.patientPhone);
  let verified: { email: string; codeId: number } | null = null;
  let staffEmail: string | null = null;
  if (source !== "staff") {
    if (!input.patientEmail || !input.emailCode) throw badRequest("Please confirm your email with the code we send you.", "bad_code");
    verified = await checkEmailCode(input.patientEmail, input.emailCode, now);
  } else if (input.patientEmail?.trim()) {
    // Reception booking by phone or at the desk: email is optional and not code-checked.
    staffEmail = normalizeEmail(input.patientEmail);
    if (!staffEmail) throw badRequest("Please enter a valid email address, or leave it empty.");
  }
  const slot = await requireOpenSlot(input.doctorId, input.startsAt, now);

  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const row = await db.transaction(async (tx) => {
        if (source !== "staff") {
          // Lock this phone number for the rest of the transaction, so two
          // requests at once can't both squeeze past the limit.
          await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${patientPhone}))`);
          const [{ n }] = await tx
            .select({ n: count() })
            .from(appointments)
            .where(
              and(
                eq(appointments.patientPhone, patientPhone),
                eq(appointments.status, "booked"),
                gt(appointments.startsAt, now),
              ),
            );
          if (n >= MAX_UPCOMING_PER_PHONE) throw conflict(TOO_MANY, "too_many_bookings");
        }
        const [row] = await tx
          .insert(appointments)
          .values({
            bookingCode: generateBookingCode(),
            doctorId: input.doctorId,
            patientName,
            patientPhone,
            patientEmail: verified?.email ?? staffEmail,
            startsAt: slot.startsAt,
            endsAt: slot.endsAt,
            source,
          })
          .returning();
        return row;
      });
      await clearBoard();
      if (verified) await markCodeUsed(verified.codeId, now);
      if (row.patientEmail) await sendConfirmation(row.id).catch((e) => console.error("Confirmation email failed", e));
      return row;
    } catch (err) {
      const code = pgErrorCode(err);
      if (code === PG_EXCLUSION_VIOLATION) throw conflict(SLOT_TAKEN, "slot_unavailable"); // the DB said no
      if (code === PG_UNIQUE_VIOLATION) continue; // booking code collision: try a new code
      throw err;
    }
  }
  throw new Error("Could not create a unique booking code.");
}

/** Patient-side lookup: needs BOTH the code and the phone used to book. */
export async function findBookingByCodeAndPhone(code: string, phone: string) {
  const c = normalizeBookingCode(code);
  const p = normalizeIndianMobile(phone);
  if (!c || !p) throw notFound(NO_MATCH);
  const [row] = await db
    .select()
    .from(appointments)
    .where(and(eq(appointments.bookingCode, c), eq(appointments.patientPhone, p)));
  if (!row) throw notFound(NO_MATCH); // same message for wrong code or wrong phone
  return row;
}

async function requireChangeable(code: string, phone: string, now: Date) {
  const appt = await findBookingByCodeAndPhone(code, phone);
  if (appt.status !== "booked") throw conflict("This booking is already cancelled.");
  if (appt.startsAt.getTime() <= now.getTime())
    throw conflict("This appointment time has already started or passed.");
  return appt;
}

export async function rescheduleAppointment(
  input: { code: string; phone: string; newStartsAt: Date },
  opts: { now?: Date } = {},
) {
  const now = opts.now ?? new Date();
  const appt = await requireChangeable(input.code, input.phone, now);
  const slot = await requireOpenSlot(appt.doctorId, input.newStartsAt, now);
  try {
    const [row] = await db
      .update(appointments)
      .set({ startsAt: slot.startsAt, endsAt: slot.endsAt, updatedAt: now })
      .where(and(eq(appointments.id, appt.id), eq(appointments.status, "booked")))
      .returning();
    if (!row) throw conflict("This booking is already cancelled.");
    await clearBoard();
    return row;
  } catch (err) {
    if (pgErrorCode(err) === PG_EXCLUSION_VIOLATION) throw conflict(SLOT_TAKEN, "slot_unavailable");
    throw err;
  }
}

export async function cancelAppointment(
  input: { code: string; phone: string },
  opts: { now?: Date } = {},
) {
  const now = opts.now ?? new Date();
  const appt = await requireChangeable(input.code, input.phone, now);
  const [row] = await db
    .update(appointments)
    .set({ status: "cancelled", cancelledAt: now, updatedAt: now })
    .where(and(eq(appointments.id, appt.id), eq(appointments.status, "booked")))
    .returning();
  if (!row) throw conflict("This booking is already cancelled.");
  await clearBoard();
  return row;
}

/** What a patient (or the AI) is allowed to see about a booking. */
export async function publicBookingView(appointmentId: number) {
  const [row] = await db
    .select({
      bookingCode: appointments.bookingCode,
      status: appointments.status,
      patientName: appointments.patientName,
      startsAt: appointments.startsAt,
      endsAt: appointments.endsAt,
      doctorId: doctors.id,
      doctorName: doctors.name,
      specialty: doctors.specialty,
      feeInr: doctors.feeInr,
    })
    .from(appointments)
    .innerJoin(doctors, eq(appointments.doctorId, doctors.id))
    .where(eq(appointments.id, appointmentId));
  if (!row) throw notFound("Booking not found.");
  return row;
}

/** "You're booked" email with the code. A failed email never undoes the booking. */
async function sendConfirmation(appointmentId: number) {
  const [a] = await db
    .select({ email: appointments.patientEmail, code: appointments.bookingCode, startsAt: appointments.startsAt,
              name: appointments.patientName, doctor: doctors.name, fee: doctors.feeInr })
    .from(appointments)
    .innerJoin(doctors, eq(appointments.doctorId, doctors.id))
    .where(eq(appointments.id, appointmentId));
  if (!a?.email) return;
  const when = `${formatDate(localDateOf(a.startsAt))} at ${formatClock(a.startsAt)}`;
  await sendEmail({
    to: a.email,
    subject: `Booked: ${a.doctor}, ${when}`,
    text: `Hi ${a.name},\n\nYou’re booked with ${a.doctor} on ${when}.\nBooking code: ${formatBookingCode(a.code)}\nFee: ₹${a.fee}, paid at the clinic.\n\nTo change or cancel, use your booking code and mobile number on our website.\nMedical emergency? Call 112.\n\nSunrise Family Clinic`,
  });
}
