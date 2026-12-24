// Admin-only actions: doctors, weekly hours, exceptions, staff accounts.
import { asc, eq } from "drizzle-orm";
import { doctorHours, doctors, faqs, scheduleExceptions, staffUsers } from "@/db/schema";
import { db, pgErrorCode, PG_UNIQUE_VIOLATION } from "@/lib/db";
import { badRequest, conflict, notFound } from "@/lib/errors";
import { parseHoursText, type WeeklyWindow } from "@/lib/hours-text";
import { hashPassword } from "@/lib/password";
import { requireRole, type Role, type SessionUser } from "@/lib/roles";
import { formatMinutes, isValidDate, parseTime } from "@/lib/time";

const ADMIN: Role[] = ["admin"];

/** Public info (patients and the AI can see this too). */
export async function listDoctorsWithHours(opts: { includeInactive?: boolean } = {}) {
  const [docs, hours] = await Promise.all([
    db.select().from(doctors).orderBy(asc(doctors.name)),
    db.select().from(doctorHours),
  ]);
  return docs
    .filter((d) => opts.includeInactive || d.active)
    .map((d) => ({
      ...d,
      hours: hours
        .filter((h) => h.doctorId === d.id)
        .map<WeeklyWindow>((h) => ({
          weekday: h.weekday,
          window: { start: parseTime(h.startsAt), end: parseTime(h.endsAt) },
        })),
    }));
}

export async function createDoctor(
  user: SessionUser,
  input: { name: string; specialty: string; feeInr: number; slotMinutes: number },
) {
  requireRole(user, ADMIN);
  const [row] = await db.insert(doctors).values(input).returning();
  return row;
}

export async function updateDoctor(
  user: SessionUser,
  id: number,
  input: Partial<{ name: string; specialty: string; feeInr: number; slotMinutes: number; active: boolean }>,
) {
  requireRole(user, ADMIN);
  const [row] = await db.update(doctors).set(input).where(eq(doctors.id, id)).returning();
  if (!row) throw notFound("Doctor not found.");
  return row;
}

/** Replaces a doctor's whole weekly schedule. Existing bookings are kept (and flagged if they no longer fit). */
export async function setDoctorHours(user: SessionUser, doctorId: number, hoursText: string) {
  requireRole(user, ADMIN);
  let rows: WeeklyWindow[];
  try {
    rows = parseHoursText(hoursText);
  } catch (e) {
    throw badRequest((e as Error).message);
  }
  await db.transaction(async (tx) => {
    const [doc] = await tx.select({ id: doctors.id }).from(doctors).where(eq(doctors.id, doctorId));
    if (!doc) throw notFound("Doctor not found.");
    await tx.delete(doctorHours).where(eq(doctorHours.doctorId, doctorId));
    if (rows.length)
      await tx.insert(doctorHours).values(
        rows.map((r) => ({
          doctorId,
          weekday: r.weekday,
          startsAt: formatMinutes(r.window.start),
          endsAt: formatMinutes(r.window.end),
        })),
      );
  });
  return { ok: true };
}

export async function listExceptions(user: SessionUser, fromDate: string) {
  requireRole(user, ["admin", "receptionist"]);
  const rows = await db.select().from(scheduleExceptions).orderBy(asc(scheduleExceptions.date));
  return rows.filter((r) => r.date >= fromDate);
}

export async function addException(
  user: SessionUser,
  input: {
    date: string;
    doctorId: number | null;
    kind: "closed" | "changed_hours";
    startsAt?: string;
    endsAt?: string;
    note?: string;
  },
) {
  requireRole(user, ADMIN);
  if (!isValidDate(input.date)) throw badRequest("Pick a valid date.");
  const changed = input.kind === "changed_hours";
  if (changed && (!input.startsAt || !input.endsAt || parseTime(input.endsAt) <= parseTime(input.startsAt)))
    throw badRequest("Changed hours need a start and an end time, end after start.");
  try {
    const [row] = await db
      .insert(scheduleExceptions)
      .values({
        date: input.date,
        doctorId: input.doctorId,
        kind: input.kind,
        startsAt: changed ? input.startsAt : null,
        endsAt: changed ? input.endsAt : null,
        note: input.note?.trim() || null,
      })
      .returning();
    return row;
  } catch (err) {
    if (pgErrorCode(err) === PG_UNIQUE_VIOLATION)
      throw conflict("There is already an exception for that day. Delete it first.");
    throw err;
  }
}

export async function deleteException(user: SessionUser, id: number) {
  requireRole(user, ADMIN);
  const [row] = await db.delete(scheduleExceptions).where(eq(scheduleExceptions.id, id)).returning();
  if (!row) throw notFound("Exception not found.");
  return row;
}

export async function listStaff(user: SessionUser) {
  requireRole(user, ADMIN);
  return db
    .select({
      id: staffUsers.id,
      email: staffUsers.email,
      name: staffUsers.name,
      role: staffUsers.role,
      doctorId: staffUsers.doctorId,
      active: staffUsers.active,
    })
    .from(staffUsers)
    .orderBy(asc(staffUsers.role), asc(staffUsers.name));
}

export async function createStaffUser(
  user: SessionUser,
  input: { email: string; name: string; password: string; role: Role; doctorId?: number | null },
) {
  requireRole(user, ADMIN);
  if (input.password.length < 10) throw badRequest("Password must be at least 10 characters.");
  const doctorId = input.role === "doctor" ? input.doctorId ?? null : null;
  if (input.role === "doctor" && !doctorId) throw badRequest("Pick which doctor this login is for.");
  try {
    const [row] = await db
      .insert(staffUsers)
      .values({
        email: input.email.trim().toLowerCase(),
        name: input.name.trim(),
        passwordHash: await hashPassword(input.password),
        role: input.role,
        doctorId,
      })
      .returning({ id: staffUsers.id, email: staffUsers.email, role: staffUsers.role });
    return row;
  } catch (err) {
    if (pgErrorCode(err) === PG_UNIQUE_VIOLATION)
      throw conflict("That email (or that doctor) already has a login.");
    throw err;
  }
}

// ---------- FAQs (answered by the chat through FAQ search) ----------

export async function listFaqs(user: SessionUser) {
  requireRole(user, ADMIN);
  const rows = await db
    .select({ id: faqs.id, question: faqs.question, answer: faqs.answer, active: faqs.active, embeddedAt: faqs.embeddedAt })
    .from(faqs)
    .orderBy(asc(faqs.id));
  return rows.map(({ embeddedAt, ...r }) => ({ ...r, ready: embeddedAt !== null }));
}

function cleanFaq(input: { question?: string; answer?: string }) {
  const question = input.question?.trim();
  const answer = input.answer?.trim();
  if (question !== undefined && (question.length < 5 || question.length > 200)) throw badRequest("The question should be 5 to 200 characters.");
  if (answer !== undefined && (answer.length < 5 || answer.length > 1000)) throw badRequest("The answer should be 5 to 1000 characters.");
  return { question, answer };
}

export async function createFaq(user: SessionUser, input: { question: string; answer: string }) {
  requireRole(user, ADMIN);
  const { question, answer } = cleanFaq(input);
  const [row] = await db.insert(faqs).values({ question: question!, answer: answer! }).returning({ id: faqs.id });
  return row;
}

/** Changing the words clears the embedding, so the chat re-reads this FAQ automatically. */
export async function updateFaq(
  user: SessionUser,
  id: number,
  input: { question?: string; answer?: string; active?: boolean },
) {
  requireRole(user, ADMIN);
  const { question, answer } = cleanFaq(input);
  const textChanged = question !== undefined || answer !== undefined;
  const [row] = await db
    .update(faqs)
    .set({
      ...(question !== undefined && { question }),
      ...(answer !== undefined && { answer }),
      ...(input.active !== undefined && { active: input.active }),
      updatedAt: new Date(),
      ...(textChanged && { embedding: null, embeddedAt: null }),
    })
    .where(eq(faqs.id, id))
    .returning({ id: faqs.id });
  if (!row) throw notFound("FAQ not found.");
  return row;
}

export async function deleteFaq(user: SessionUser, id: number) {
  requireRole(user, ADMIN);
  const [row] = await db.delete(faqs).where(eq(faqs.id, id)).returning({ id: faqs.id });
  if (!row) throw notFound("FAQ not found.");
  return row;
}
