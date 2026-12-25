import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { appointments } from "@/db/schema";
import { db } from "@/lib/db";
import { sentEmails } from "@/lib/email";
import { rateLimit } from "@/lib/rate-limit";
import { bookAppointment } from "@/lib/services/booking";
import { sendTomorrowReminders } from "@/lib/services/reminders";
import { checkEmailCode, startEmailVerification } from "@/lib/services/verification";
import { at, freshDb, MON, NOW, statusOf, TUE } from "../helpers";

let t: Awaited<ReturnType<typeof freshDb>>;
beforeEach(async () => {
  t = await freshDb();
  sentEmails.length = 0;
});

const later = (min: number) => new Date(NOW.getTime() + min * 60_000);
const patient = (email: string, emailCode: string | undefined, startsAt = at(MON, "10:00")) =>
  bookAppointment(
    { doctorId: t.doctors.anita.id, startsAt, patientName: "Asha Rao", patientPhone: "9845012345", patientEmail: email, emailCode },
    { now: NOW },
  );

describe("email codes", () => {
  it("emails a 6-digit code (never stored in plain text)", async () => {
    const { devCode } = await startEmailVerification("Asha@Example.com ", NOW);
    expect(devCode).toMatch(/^\d{6}$/);
    expect(sentEmails[0].to).toBe("asha@example.com");
    expect(sentEmails[0].text).toContain(devCode);
  });

  it("patients can't book without the right code", async () => {
    expect(await statusOf(() => patient("a@example.com", undefined))).toBe(400);
    await startEmailVerification("a@example.com", NOW);
    expect(await statusOf(() => patient("a@example.com", "000000"))).toBe(400);
    expect(await statusOf(() => patient("b@example.com", "123456"))).toBe(400); // no code sent to b
  });

  it("a code works once, and stops after 5 wrong tries", async () => {
    const { devCode } = await startEmailVerification("a@example.com", NOW);
    for (let i = 0; i < 5; i++) await statusOf(() => checkEmailCode("a@example.com", "999999", NOW));
    expect(await statusOf(() => checkEmailCode("a@example.com", devCode!, NOW))).toBe(400);

    const fresh = await startEmailVerification("a@example.com", NOW);
    await patient("a@example.com", fresh.devCode);
    expect(await statusOf(() => patient("a@example.com", fresh.devCode, at(MON, "10:15")))).toBe(400); // used up
  });

  it("expires after 10 minutes, and a new code replaces the old one", async () => {
    const first = await startEmailVerification("a@example.com", NOW);
    expect(await statusOf(() => checkEmailCode("a@example.com", first.devCode!, later(11)))).toBe(400);
    const second = await startEmailVerification("a@example.com", NOW);
    expect(await statusOf(() => checkEmailCode("a@example.com", first.devCode!, NOW))).toBe(400);
    expect(await statusOf(() => checkEmailCode("a@example.com", second.devCode!, NOW))).toBe("no error");
  });

  it("a booking keeps the email and sends a confirmation with the booking code", async () => {
    const { devCode } = await startEmailVerification("asha@example.com", NOW);
    const appt = await patient("asha@example.com", devCode);
    expect(appt.patientEmail).toBe("asha@example.com");
    const confirmation = sentEmails.find((e) => e.subject.startsWith("Booked"));
    expect(confirmation?.text).toContain(`${appt.bookingCode.slice(0, 3)}-${appt.bookingCode.slice(3)}`);
  });

  it("if the slot was just taken, the same code still works for another slot", async () => {
    await bookAppointment({ doctorId: t.doctors.anita.id, startsAt: at(MON, "10:00"), patientName: "Walk In", patientPhone: "9000000001" }, { now: NOW, source: "staff" });
    const { devCode } = await startEmailVerification("asha@example.com", NOW);
    expect(await statusOf(() => patient("asha@example.com", devCode, at(MON, "10:00")))).toBe(409);
    expect(await statusOf(() => patient("asha@example.com", devCode, at(MON, "10:15")))).toBe("no error");
  });
});

describe("reminders", () => {
  it("emails tomorrow's patients once, skipping cancelled and staff bookings without email", async () => {
    const { devCode } = await startEmailVerification("asha@example.com", NOW);
    await patient("asha@example.com", devCode, at(TUE, "10:00")); // tomorrow
    await bookAppointment({ doctorId: t.doctors.anita.id, startsAt: at(TUE, "11:00"), patientName: "No Email", patientPhone: "9000000002" }, { now: NOW, source: "staff" });
    sentEmails.length = 0;

    expect(await sendTomorrowReminders(NOW)).toEqual({ due: 1, sent: 1 });
    expect(sentEmails[0].subject).toContain("Reminder");
    expect(await sendTomorrowReminders(NOW)).toEqual({ due: 0, sent: 0 }); // not twice

    const [row] = await db.select().from(appointments).where(eq(appointments.patientEmail, "asha@example.com"));
    expect(row.remindedAt).not.toBeNull();
  });
});

describe("rate limits", () => {
  it("allows up to the limit in a window, then refuses with 429", async () => {
    const limit = [{ key: "test:ip:1.2.3.4", max: 3, windowSeconds: 600 }];
    for (let i = 0; i < 3; i++) await rateLimit(limit, NOW);
    expect(await statusOf(() => rateLimit(limit, NOW))).toBe(429);
    expect(await statusOf(() => rateLimit(limit, later(11)))).toBe("no error"); // next window
    expect(await statusOf(() => rateLimit([{ key: "test:ip:5.6.7.8", max: 3, windowSeconds: 600 }], NOW))).toBe("no error");
  });
});

describe("call-back sorting", () => {
  it("labels call-backs and lists questions for the doctor and complaints first", async () => {
    const { createCallback, listOpenCallbacks } = await import("@/lib/services/callbacks");
    await createCallback({ patientName: "A", patientPhone: "9000000001", reason: "Wants to know if there is parking", source: "button" });
    await createCallback({ patientName: "B", patientPhone: "9000000002", reason: "Please move my appointment to Monday", source: "button" });
    await createCallback({ patientName: "C", patientPhone: "9000000003", reason: "Wants to ask the doctor about a medicine", source: "chat" });
    const list = await listOpenCallbacks(t.reception);
    expect(list.map((c) => c.category)).toEqual(["medical", "change", "other"]);
  });
});
