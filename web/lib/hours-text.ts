// Weekly hours as simple text, one day per line:
//   Mon 09:00-13:00, 17:00-20:00
//   Sat 09:00-13:00
import { formatMinutes, parseTime, WEEKDAY_NAMES } from "@/lib/time";
import type { Window } from "@/lib/slots";

export type WeeklyWindow = { weekday: number; window: Window };

export function parseHoursText(text: string): WeeklyWindow[] {
  const out: WeeklyWindow[] = [];
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    const m = /^([A-Za-z]{3})\s+(.+)$/.exec(line);
    const weekday = m ? WEEKDAY_NAMES.findIndex((d) => d.toLowerCase() === m[1].toLowerCase()) : -1;
    if (!m || weekday < 0) throw new Error(`Line "${line}": start with a day like Mon, Tue, Sat.`);
    for (const part of m[2].split(",")) {
      const r = /^\s*(\d{2}:\d{2})\s*-\s*(\d{2}:\d{2})\s*$/.exec(part);
      if (!r) throw new Error(`Line "${line}": times must look like 09:00-13:00.`);
      const start = parseTime(r[1]);
      const end = parseTime(r[2]);
      if (end <= start || end > 24 * 60) throw new Error(`Line "${line}": end must be after start.`);
      out.push({ weekday, window: { start, end } });
    }
  }
  // No overlapping windows on the same day
  for (const a of out)
    for (const b of out)
      if (a !== b && a.weekday === b.weekday && a.window.start < b.window.end && b.window.start < a.window.end)
        throw new Error(`${WEEKDAY_NAMES[a.weekday]} has overlapping times.`);
  return out;
}

export function hoursToText(rows: WeeklyWindow[]): string {
  const byDay = new Map<number, string[]>();
  for (const r of [...rows].sort((a, b) => a.weekday - b.weekday || a.window.start - b.window.start)) {
    const list = byDay.get(r.weekday) ?? [];
    list.push(`${formatMinutes(r.window.start)}-${formatMinutes(r.window.end)}`);
    byDay.set(r.weekday, list);
  }
  return [...byDay].map(([d, ws]) => `${WEEKDAY_NAMES[d]} ${ws.join(", ")}`).join("\n");
}
