// One test per role: access is enforced in the server code, not by hiding buttons.
import { beforeEach, describe, expect, it } from "vitest";
import { bookAppointment } from "@/lib/services/booking";
import {
  listAppointmentsForDay,
  listFlaggedAppointments,
  staffCancelAppointment,
} from "@/lib/services/appointments-staff";
import { listOpenCallbacks, markCallbackDone, createCallback } from "@/lib/services/callbacks";
import { addException, createStaffUser, setDoctorHours, updateDoctor } from "@/lib/services/admin";
import { at, freshDb, MON, NOW, statusOf, TUE } from "../helpers";

let t: Awaited<ReturnType<typeof freshDb>>;
beforeEach(async () => {
  t = await freshDb();
  await bookAppointment(
    { doctorId: t.doctors.anita.id, startsAt: at(MON, "09:00"), patientName: "Anita Patient", patientPhone: "9000000001" },
    { now: NOW, source: "staff" },
  );
  await bookAppointment(
    { doctorId: t.doctors.vikram.id, startsAt: at(MON, "10:00"), patientName: "Vikram Patient", patientPhone: "9000000002" },
    { now: NOW, source: "staff" },
  );
});

const newStaff = { email: "new@sunrise.test", name: "New Person", password: "long-enough-pw", role: "receptionist" as const };
const leave = { date: TUE, doctorId: null, kind: "closed" as const };

describe("doctor", () => {
  it("sees only their own schedule", async () => {
    const rows = await listAppointmentsForDay(t.drAnita, { date: MON });
    expect(rows.map((r) => r.patientName)).toEqual(["Anita Patient"]);
  });
  it("is blocked from another doctor's schedule", async () => {
    expect(await statusOf(() => listAppointmentsForDay(t.drAnita, { date: MON, doctorId: t.doctors.vikram.id }))).toBe(403);
  });
  it("can't cancel bookings, read call-backs, add staff or change hours", async () => {
    const [row] = await listAppointmentsForDay(t.drAnita, { date: MON });
    expect(await statusOf(() => staffCancelAppointment(t.drAnita, row.id))).toBe(403);
    expect(await statusOf(() => listOpenCallbacks(t.drAnita))).toBe(403);
    expect(await statusOf(() => listFlaggedAppointments(t.drAnita))).toBe(403);
    expect(await statusOf(() => createStaffUser(t.drAnita, newStaff))).toBe(403);
    expect(await statusOf(() => setDoctorHours(t.drAnita, t.doctors.anita.id, "Mon 09:00-10:00"))).toBe(403);
  });
});

describe("receptionist", () => {
  it("sees every doctor's bookings and can cancel them", async () => {
    const rows = await listAppointmentsForDay(t.reception, { date: MON });
    expect(rows).toHaveLength(2);
    expect(await statusOf(() => staffCancelAppointment(t.reception, rows[0].id))).toBe("no error");
  });
  it("manages call-backs", async () => {
    const cb = await createCallback({ patientName: "X", patientPhone: "9000000003", reason: "Call me", source: "button" });
    expect(await listOpenCallbacks(t.reception)).toHaveLength(1);
    await markCallbackDone(t.reception, cb.id);
    expect(await listOpenCallbacks(t.reception)).toHaveLength(0);
  });
  it("can't add staff, change doctors or add holidays", async () => {
    expect(await statusOf(() => createStaffUser(t.reception, newStaff))).toBe(403);
    expect(await statusOf(() => updateDoctor(t.reception, t.doctors.anita.id, { feeInr: 1 }))).toBe(403);
    expect(await statusOf(() => addException(t.reception, leave))).toBe(403);
  });
});

describe("admin", () => {
  it("adds staff, changes doctors and hours, adds holidays", async () => {
    expect(await statusOf(() => createStaffUser(t.admin, newStaff))).toBe("no error");
    expect(await statusOf(() => updateDoctor(t.admin, t.doctors.anita.id, { feeInr: 450 }))).toBe("no error");
    expect(await statusOf(() => setDoctorHours(t.admin, t.doctors.anita.id, "Mon 09:00-12:00"))).toBe("no error");
    expect(await statusOf(() => addException(t.admin, leave))).toBe("no error");
  });
  it("a doctor login must be linked to a doctor", async () => {
    expect(await statusOf(() => createStaffUser(t.admin, { ...newStaff, role: "doctor" }))).toBe(400);
  });
  it("duplicate email is a clear conflict", async () => {
    expect(await statusOf(() => createStaffUser(t.admin, { ...newStaff, email: "reception@sunrise.test" }))).toBe(409);
  });
});

describe("reception booking for phone calls and walk-ins", () => {
  it("reception books without an email code; doctors can't", async () => {
    const { staffBookAppointment } = await import("@/lib/services/appointments-staff");
    const { sentEmails } = await import("@/lib/email");
    sentEmails.length = 0;
    const input = { doctorId: t.doctors.anita.id, startsAt: at(MON, "11:00"), patientName: "Walk In", patientPhone: "9000000077", patientEmail: "walkin@example.com" };
    const b = await staffBookAppointment(t.reception, input, NOW);
    expect(b.patientName).toBe("Walk In");
    expect(sentEmails.some((e) => e.to === "walkin@example.com" && e.subject.startsWith("Booked"))).toBe(true);
    expect(await statusOf(() => staffBookAppointment(t.drAnita, { ...input, startsAt: at(MON, "11:15") }, NOW))).toBe(403);
  });
});
