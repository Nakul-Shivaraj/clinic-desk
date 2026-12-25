import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { appointments, scheduleExceptions } from "@/db/schema";
import { db } from "@/lib/db";
import {
  bookAppointment,
  cancelAppointment,
  findOpenDays,
  findOpenSlots,
  rescheduleAppointment,
} from "@/lib/services/booking";
import { listFlaggedAppointments } from "@/lib/services/appointments-staff";
import { addDays } from "@/lib/time";
import { startEmailVerification } from "@/lib/services/verification";
import { at, freshDb, MON, NOW, statusOf, SUN, TUE } from "../helpers";

let t: Awaited<ReturnType<typeof freshDb>>;
beforeEach(async () => {
  t = await freshDb();
});

// A patient booking: email code first (test mode returns the code), then book.
let n = 0;
const book = async (doctorId: number, startsAt: Date, phone = "+91 98450 12345", name = "Test Patient") => {
  const email = `patient${++n}@example.com`;
  const { devCode } = await startEmailVerification(email, NOW);
  return bookAppointment(
    { doctorId, startsAt, patientName: name, patientPhone: phone, patientEmail: email, emailCode: devCode },
    { now: NOW },
  );
};

describe("open slots", () => {
  it("Dr. Anita on Monday: 15-min slots, 9-1 and 5-8", async () => {
    const slots = await findOpenSlots(t.doctors.anita.id, MON, NOW);
    expect(slots).toHaveLength(16 + 12);
    expect(slots[0].startsAt).toEqual(at(MON, "09:00"));
    expect(slots[16].startsAt).toEqual(at(MON, "17:00"));
  });

  it("no slots on Sunday, or for Dr. Meera on Monday", async () => {
    expect(await findOpenSlots(t.doctors.anita.id, SUN, NOW)).toEqual([]);
    expect(await findOpenSlots(t.doctors.meera.id, MON, NOW)).toEqual([]);
  });

  it("whole-clinic closure removes every doctor's slots; doctor leave only theirs", async () => {
    await db.insert(scheduleExceptions).values({ date: TUE, doctorId: t.doctors.meera.id, kind: "closed" });
    expect(await findOpenSlots(t.doctors.meera.id, TUE, NOW)).toEqual([]);
    expect((await findOpenSlots(t.doctors.anita.id, TUE, NOW)).length).toBeGreaterThan(0);

    await db.insert(scheduleExceptions).values({ date: TUE, doctorId: null, kind: "closed", note: "Holiday" });
    expect(await findOpenSlots(t.doctors.anita.id, TUE, NOW)).toEqual([]);
  });

  it("nothing beyond 30 days", async () => {
    expect(await findOpenSlots(t.doctors.anita.id, addDays(MON, 31), NOW)).toEqual([]);
  });
});

describe("booking", () => {
  it("books an offered slot and stores a clean phone + readable code", async () => {
    const appt = await book(t.doctors.anita.id, at(MON, "09:15"));
    expect(appt.patientPhone).toBe("9845012345");
    expect(appt.bookingCode).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(appt.endsAt).toEqual(at(MON, "09:30"));
  });

  it("refuses a time that isn't an offered slot (no invented slots)", async () => {
    expect(await statusOf(() => book(t.doctors.anita.id, at(MON, "09:07")))).toBe(409);
    expect(await statusOf(() => book(t.doctors.anita.id, at(MON, "14:00")))).toBe(409); // lunch break
    expect(await statusOf(() => book(t.doctors.anita.id, at(MON, "07:00")))).toBe(409); // before now
  });

  it("refuses bad phone numbers", async () => {
    expect(await statusOf(() => book(t.doctors.anita.id, at(MON, "09:00"), "12345"))).toBe(400);
  });

  it("second booking for the same slot is rejected", async () => {
    await book(t.doctors.anita.id, at(MON, "10:00"));
    expect(await statusOf(() => book(t.doctors.anita.id, at(MON, "10:00"), "9000000002"))).toBe(409);
  });

  it("the DATABASE blocks overlaps even if app checks are skipped", async () => {
    await book(t.doctors.anita.id, at(MON, "10:00"));
    const direct = db.insert(appointments).values({
      bookingCode: "ZZZZZZ",
      doctorId: t.doctors.anita.id,
      patientName: "Sneaky",
      patientPhone: "9000000003",
      startsAt: at(MON, "10:05"), // overlaps 10:00-10:15
      endsAt: at(MON, "10:20"),
    });
    await expect(direct).rejects.toSatisfy((e: unknown) => {
      const err = e as { code?: string; cause?: { code?: string } };
      return (err.code ?? err.cause?.code) === "23P01";
    });
  });

  it("two people racing for one slot: exactly one wins", async () => {
    const slot = at(MON, "11:00");
    const results = await Promise.allSettled([
      book(t.doctors.anita.id, slot, "9000000011", "Patient A"),
      book(t.doctors.anita.id, slot, "9000000012", "Patient B"),
      book(t.doctors.anita.id, slot, "9000000013", "Patient C"),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("back-to-back slots are fine (09:00-09:15 and 09:15-09:30)", async () => {
    await book(t.doctors.anita.id, at(MON, "09:00"));
    await expect(book(t.doctors.anita.id, at(MON, "09:15"), "9000000004")).resolves.toBeTruthy();
  });

  it("different doctors can have the same time", async () => {
    await book(t.doctors.anita.id, at(MON, "10:00"));
    await expect(book(t.doctors.vikram.id, at(MON, "10:00"), "9000000005")).resolves.toBeTruthy();
  });
});

describe("change and cancel", () => {
  it("needs the booking code AND the same phone", async () => {
    const appt = await book(t.doctors.anita.id, at(MON, "12:00"));
    expect(await statusOf(() => cancelAppointment({ code: appt.bookingCode, phone: "9000000099" }, { now: NOW }))).toBe(404);
    expect(await statusOf(() => cancelAppointment({ code: "ABCDEF", phone: "9845012345" }, { now: NOW }))).toBe(404);
    expect(await statusOf(() => cancelAppointment({ code: appt.bookingCode, phone: "98450 12345" }, { now: NOW }))).toBe("no error");
  });

  it("cancelling frees the slot right away (status change, row kept)", async () => {
    const appt = await book(t.doctors.anita.id, at(MON, "12:00"));
    await cancelAppointment({ code: appt.bookingCode, phone: "9845012345" }, { now: NOW });
    await expect(book(t.doctors.anita.id, at(MON, "12:00"), "9000000006")).resolves.toBeTruthy();
    const rows = await db.select().from(appointments).where(sql`${appointments.id} = ${appt.id}`);
    expect(rows[0].status).toBe("cancelled");
  });

  it("reschedule moves the booking and frees the old slot", async () => {
    const appt = await book(t.doctors.anita.id, at(MON, "12:00"));
    const moved = await rescheduleAppointment(
      { code: appt.bookingCode, phone: "9845012345", newStartsAt: at(MON, "17:30") },
      { now: NOW },
    );
    expect(moved.bookingCode).toBe(appt.bookingCode);
    expect(moved.startsAt).toEqual(at(MON, "17:30"));
    const open = await findOpenSlots(t.doctors.anita.id, MON, NOW);
    expect(open.some((s) => s.startsAt.getTime() === at(MON, "12:00").getTime())).toBe(true);
  });

  it("can't reschedule into someone else's slot", async () => {
    const mine = await book(t.doctors.anita.id, at(MON, "12:00"));
    await book(t.doctors.anita.id, at(MON, "12:15"), "9000000007");
    expect(
      await statusOf(() =>
        rescheduleAppointment({ code: mine.bookingCode, phone: "9845012345", newStartsAt: at(MON, "12:15") }, { now: NOW }),
      ),
    ).toBe(409);
  });

  it("can't change a booking that already started", async () => {
    const appt = await book(t.doctors.anita.id, at(MON, "09:00"));
    const later = at(MON, "09:05");
    expect(await statusOf(() => cancelAppointment({ code: appt.bookingCode, phone: "9845012345" }, { now: later }))).toBe(409);
  });
});

describe("leave added after bookings exist", () => {
  it("does NOT cancel; flags the booking for staff", async () => {
    const appt = await book(t.doctors.meera.id, at(TUE, "16:00"));
    await book(t.doctors.anita.id, at(TUE, "09:00"), "9000000008"); // unaffected
    await db.insert(scheduleExceptions).values({ date: TUE, doctorId: t.doctors.meera.id, kind: "closed" });

    const flagged = await listFlaggedAppointments(t.reception, NOW);
    expect(flagged.map((f) => f.id)).toEqual([appt.id]);
    expect(flagged[0].status).toBe("booked");
  });

  it("also flags bookings outside newly changed hours", async () => {
    const early = await book(t.doctors.anita.id, at(TUE, "09:00"));
    await book(t.doctors.anita.id, at(TUE, "11:00"), "9000000009");
    await db.insert(scheduleExceptions).values({
      date: TUE, doctorId: t.doctors.anita.id, kind: "changed_hours", startsAt: "10:00", endsAt: "13:00",
    });
    const flagged = await listFlaggedAppointments(t.admin, NOW);
    expect(flagged.map((f) => f.id)).toEqual([early.id]);
  });
});

describe("max 3 upcoming bookings per phone", () => {
  const times = ["09:00", "09:15", "09:30", "09:45"];

  it("4th booking from the same phone is refused", async () => {
    for (const tm of times.slice(0, 3)) await book(t.doctors.anita.id, at(MON, tm));
    expect(await statusOf(() => book(t.doctors.anita.id, at(MON, "09:45")))).toBe(409);
  });

  it("cancelling one frees a place", async () => {
    const first = await book(t.doctors.anita.id, at(MON, "09:00"));
    await book(t.doctors.anita.id, at(MON, "09:15"));
    await book(t.doctors.anita.id, at(MON, "09:30"));
    await cancelAppointment({ code: first.bookingCode, phone: "9845012345" }, { now: NOW });
    expect(await statusOf(() => book(t.doctors.anita.id, at(MON, "09:45")))).toBe("no error");
  });

  it("holds even when 4 requests arrive at once", async () => {
    const results = await Promise.allSettled(times.map((tm) => book(t.doctors.anita.id, at(MON, tm))));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
  });

  it("staff can book more for the same phone", async () => {
    for (const tm of times)
      await bookAppointment(
        { doctorId: t.doctors.anita.id, startsAt: at(MON, tm), patientName: "Walk In", patientPhone: "9845012345" },
        { now: NOW, source: "staff" },
      );
  });
});

describe("open days", () => {
  it("lists only days with open slots, within 30 days", async () => {
    const days = await findOpenDays(t.doctors.meera.id, NOW);
    expect(days.length).toBeGreaterThan(0);
    expect(days.every((d) => d.openSlots === 12)).toBe(true); // Tue/Thu 4-8 pm, 20-min slots
    expect(days[0].date).toBe(TUE);
    expect(days.at(-1)!.date <= addDays(MON, 30)).toBe(true);
  });
});

describe("home page board (one pass for all doctors)", () => {
  it("finds the same first free time as checking each doctor separately", async () => {
    const { firstOpenSlots } = await import("@/lib/services/booking");
    await book(t.doctors.anita.id, at(MON, "09:00")); // take some early slots
    await book(t.doctors.anita.id, at(MON, "09:15"));
    const fast = await firstOpenSlots(NOW);
    for (const doc of Object.values(t.doctors)) {
      const days = await findOpenDays(doc.id, NOW);
      const expected = days.length ? (await findOpenSlots(doc.id, days[0].date, NOW))[0] : null;
      expect(fast.get(doc.id)?.startsAt.toISOString() ?? null).toBe(expected?.startsAt.toISOString() ?? null);
    }
  });
});
