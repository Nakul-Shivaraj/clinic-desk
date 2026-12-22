// THE place for booking rules. Button flow, staff dashboard and (later) the
// AI agent all go through these functions via the Next.js API.
import { and, eq, gt, lt } from "drizzle-orm";
import { appointments, doctors } from "@/db/schema";
import { db, pgErrorCode, PG_EXCLUSION_VIOLATION, PG_UNIQUE_VIOLATION } from "@/lib/db";
import { generateBookingCode, normalizeBookingCode } from "@/lib/code";
import { badRequest, conflict, notFound } from "@/lib/errors";
import { normalizeIndianMobile } from "@/lib/phone";
import { buildSlots, effectiveWindows, type Slot } from "@/lib/slots";
import { isValidDate, localDateOf, localToUtc } from "@/lib/time";
import { loadDayRules } from "@/lib/services/schedule-rules";

type Source = "button" | "chat" | "staff";

const SLOT_TAKEN = "Sorry, that time was just taken. Please pick another slot.";
const NOT_OFFERED = "That time isn't an open slot. Please pick from the list of open slots.";
const NO_MATCH = "No booking found with that code and phone number.";

async function getDoctor(doctorId: number) {
  const [doc] = await db.select().from(doctors).where(eq(doctors.id, doctorId));
  if (!doc) throw notFound("Doctor not found.");
  return doc;
}

/** Open slots for one doctor on one local date. Never returns past or >30-day slots. */
export async function findOpenSlots(
  doctorId: number,
  date: string,
  now = new Date(),
): Promise<Slot[]> {
  if (!isValidDate(date)) throw badRequest("Date must look like 2026-12-21.");
  const doc = await getDoctor(doctorId);
  if (!doc.active) return [];

  const windows = effectiveWindows(await loadDayRules(doctorId, date));
  if (windows.length === 0) return [];

  const dayStart = localToUtc(date, 0);
  const dayEnd = localToUtc(date, 24 * 60);
  const booked = await db
    .select({ startsAt: appointments.startsAt, endsAt: appointments.endsAt })
    .from(appointments)
    .where(
      and(
        eq(appointments.doctorId, doctorId),
        eq(appointments.status, "booked"),
        lt(appointments.startsAt, dayEnd),
        gt(appointments.endsAt, dayStart),
      ),
    );

  return buildSlots({ date, slotMinutes: doc.slotMinutes, windows, booked, now });
}

/** The requested start must exactly match an open slot. Nothing is ever invented. */
async function requireOpenSlot(doctorId: number, startsAt: Date, now: Date): Promise<Slot> {
  if (Number.isNaN(startsAt.getTime())) throw badRequest("Invalid start time.");
  const slots = await findOpenSlots(doctorId, localDateOf(startsAt), now);
  const slot = slots.find((s) => s.startsAt.getTime() === startsAt.getTime());
  if (!slot) throw conflict(NOT_OFFERED);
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
  input: { doctorId: number; startsAt: Date; patientName: string; patientPhone: string },
  opts: { now?: Date; source?: Source } = {},
) {
  const now = opts.now ?? new Date();
  const patientName = cleanName(input.patientName);
  const patientPhone = cleanPhone(input.patientPhone);
  const slot = await requireOpenSlot(input.doctorId, input.startsAt, now);

  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const [row] = await db
        .insert(appointments)
        .values({
          bookingCode: generateBookingCode(),
          doctorId: input.doctorId,
          patientName,
          patientPhone,
          startsAt: slot.startsAt,
          endsAt: slot.endsAt,
          source: opts.source ?? "button",
        })
        .returning();
      return row;
    } catch (err) {
      const code = pgErrorCode(err);
      if (code === PG_EXCLUSION_VIOLATION) throw conflict(SLOT_TAKEN); // the DB said no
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
    return row;
  } catch (err) {
    if (pgErrorCode(err) === PG_EXCLUSION_VIOLATION) throw conflict(SLOT_TAKEN);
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
  return row;
}
