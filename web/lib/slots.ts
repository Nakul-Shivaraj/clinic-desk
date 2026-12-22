// Pure slot logic (no database), so it's easy to unit test.
import { addDays, localToUtc, todayLocal, weekdayOf } from "@/lib/time";

export const MAX_DAYS_AHEAD = 30;

/** A time window in minutes after local midnight, e.g. 9:00-13:00 = {540, 780}. */
export type Window = { start: number; end: number };

export type DayException =
  | { kind: "closed" }
  | { kind: "changed_hours"; window: Window };

export type DayRules = {
  clinicHours: Window[];
  doctorHours: Window[];
  clinicException?: DayException;
  doctorException?: DayException;
};

export type Slot = { startsAt: Date; endsAt: Date };

/** When can this doctor see patients on this day? Doctor hours inside clinic hours. */
export function effectiveWindows(r: DayRules): Window[] {
  if (r.clinicException?.kind === "closed" || r.doctorException?.kind === "closed") return [];
  const clinic =
    r.clinicException?.kind === "changed_hours" ? [r.clinicException.window] : r.clinicHours;
  const doctor =
    r.doctorException?.kind === "changed_hours" ? [r.doctorException.window] : r.doctorHours;

  const out: Window[] = [];
  for (const d of doctor) {
    for (const c of clinic) {
      const start = Math.max(d.start, c.start);
      const end = Math.min(d.end, c.end);
      if (start < end) out.push({ start, end });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

/** Is [start, end) fully inside one of the windows? */
export function fitsWindows(windows: Window[], start: number, end: number): boolean {
  return windows.some((w) => start >= w.start && end <= w.end);
}

/** Is this date inside the booking window (today .. today + 30 days)? */
export function isBookableDate(date: string, now: Date): boolean {
  const today = todayLocal(now);
  return date >= today && date <= addDays(today, MAX_DAYS_AHEAD);
}

export function buildSlots(opts: {
  date: string;
  slotMinutes: number;
  windows: Window[];
  booked: Slot[];
  now: Date;
}): Slot[] {
  const { date, slotMinutes, windows, booked, now } = opts;
  if (!isBookableDate(date, now)) return [];
  const latest = now.getTime() + MAX_DAYS_AHEAD * 24 * 60 * 60_000;

  const slots: Slot[] = [];
  for (const w of windows) {
    for (let t = w.start; t + slotMinutes <= w.end; t += slotMinutes) {
      const startsAt = localToUtc(date, t);
      const endsAt = localToUtc(date, t + slotMinutes);
      if (startsAt.getTime() <= now.getTime()) continue; // no past slots, incl. earlier today
      if (startsAt.getTime() > latest) continue;
      const taken = booked.some(
        (b) => b.startsAt.getTime() < endsAt.getTime() && b.endsAt.getTime() > startsAt.getTime(),
      );
      if (!taken) slots.push({ startsAt, endsAt });
    }
  }
  return slots;
}

/** Group raw rows into one day's rules. Used by booking and by the "flagged" check. */
export function dayRulesFor(
  date: string,
  doctorId: number,
  data: {
    clinicHours: { weekday: number; window: Window }[];
    doctorHours: { doctorId: number; weekday: number; window: Window }[];
    exceptions: { date: string; doctorId: number | null; exception: DayException }[];
  },
): DayRules {
  const wd = weekdayOf(date);
  return {
    clinicHours: data.clinicHours.filter((h) => h.weekday === wd).map((h) => h.window),
    doctorHours: data.doctorHours
      .filter((h) => h.doctorId === doctorId && h.weekday === wd)
      .map((h) => h.window),
    clinicException: data.exceptions.find((e) => e.date === date && e.doctorId === null)
      ?.exception,
    doctorException: data.exceptions.find((e) => e.date === date && e.doctorId === doctorId)
      ?.exception,
  };
}
