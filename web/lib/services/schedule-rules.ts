// Loads hours + exceptions from the DB in the shape lib/slots.ts expects.
import { and, gte, lte } from "drizzle-orm";
import { db } from "@/lib/db";
import { clinicHours, doctorHours, scheduleExceptions } from "@/db/schema";
import { dayRulesFor, type DayException, type DayRules } from "@/lib/slots";
import { parseTime } from "@/lib/time";

export type ScheduleData = Parameters<typeof dayRulesFor>[2];

export async function loadScheduleData(fromDate: string, toDate: string): Promise<ScheduleData> {
  const [ch, dh, ex] = await Promise.all([
    db.select().from(clinicHours),
    db.select().from(doctorHours),
    db
      .select()
      .from(scheduleExceptions)
      .where(and(gte(scheduleExceptions.date, fromDate), lte(scheduleExceptions.date, toDate))),
  ]);

  return {
    clinicHours: ch.map((h) => ({
      weekday: h.weekday,
      window: { start: parseTime(h.opensAt), end: parseTime(h.closesAt) },
    })),
    doctorHours: dh.map((h) => ({
      doctorId: h.doctorId,
      weekday: h.weekday,
      window: { start: parseTime(h.startsAt), end: parseTime(h.endsAt) },
    })),
    exceptions: ex.map((e) => ({
      date: e.date,
      doctorId: e.doctorId,
      exception: (e.kind === "closed"
        ? { kind: "closed" }
        : {
            kind: "changed_hours",
            window: { start: parseTime(e.startsAt!), end: parseTime(e.endsAt!) },
          }) as DayException,
    })),
  };
}

export async function loadDayRules(doctorId: number, date: string): Promise<DayRules> {
  return dayRulesFor(date, doctorId, await loadScheduleData(date, date));
}
