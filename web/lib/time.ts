// Clinic time helpers. India has no daylight saving, so Asia/Kolkata is
// always UTC+05:30. Dates are "YYYY-MM-DD" strings in clinic local time.

export const CLINIC_TZ = "Asia/Kolkata";
const OFFSET_MS = 330 * 60_000;
const DAY_MS = 24 * 60 * 60_000;

function parts(date: string): [number, number, number] {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) throw new Error(`Bad date: ${date}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/** Local date + minutes after local midnight -> real UTC moment. */
export function localToUtc(date: string, minutes: number): Date {
  const [y, mo, d] = parts(date);
  return new Date(Date.UTC(y, mo - 1, d, 0, minutes) - OFFSET_MS);
}

/** UTC moment -> local "YYYY-MM-DD". */
export function localDateOf(at: Date): string {
  return new Date(at.getTime() + OFFSET_MS).toISOString().slice(0, 10);
}

/** UTC moment -> minutes after local midnight. */
export function localMinutesOf(at: Date): number {
  const s = new Date(at.getTime() + OFFSET_MS);
  return s.getUTCHours() * 60 + s.getUTCMinutes();
}

export function todayLocal(now: Date = new Date()): string {
  return localDateOf(now);
}

/** 0 = Sunday ... 6 = Saturday */
export function weekdayOf(date: string): number {
  const [y, mo, d] = parts(date);
  return new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
}

export function addDays(date: string, days: number): string {
  const [y, mo, d] = parts(date);
  return new Date(Date.UTC(y, mo - 1, d) + days * DAY_MS).toISOString().slice(0, 10);
}

export function isValidDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  return addDays(date, 0) === date; // rejects 2026-02-30
}

/** "09:00" or "09:00:00" -> 540 */
export function parseTime(t: string): number {
  const m = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(t);
  if (!m) throw new Error(`Bad time: ${t}`);
  return Number(m[1]) * 60 + Number(m[2]);
}

/** 540 -> "09:00" */
export function formatMinutes(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}

/** UTC moment -> "9:15 am" in clinic time, for display. */
export function formatClock(at: Date): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: CLINIC_TZ,
    hour: "numeric",
    minute: "2-digit",
  }).format(at);
}

/** "2026-12-21" -> "Mon, 21 Dec 2026" */
export function formatDate(date: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${date}T00:00:00Z`));
}

export const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
