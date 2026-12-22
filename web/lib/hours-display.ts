import type { WeeklyWindow } from "@/lib/hours-text";

const ORDER = [1, 2, 3, 4, 5, 6, 0]; // Mon .. Sun
const NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "17:30" -> "5:30 pm" */
export function prettyTime(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  const suffix = h >= 12 ? "pm" : "am";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${h12} ${suffix}` : `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** One row per weekday, Mon first: { day: "Monday", text: "9 am – 1 pm, 5 pm – 8 pm" | "Closed" } */
export function weekTable(rows: WeeklyWindow[]) {
  return ORDER.map((wd) => {
    const ws = rows.filter((r) => r.weekday === wd).sort((a, b) => a.window.start - b.window.start);
    return {
      day: NAMES[wd],
      text: ws.length
        ? ws.map((w) => `${prettyTime(w.window.start)} – ${prettyTime(w.window.end)}`).join(", ")
        : "Closed",
    };
  });
}

/** "Mon, Wed, Fri, Sat" */
export function workingDays(rows: WeeklyWindow[]): string {
  return ORDER.filter((wd) => rows.some((r) => r.weekday === wd))
    .map((wd) => NAMES[wd].slice(0, 3))
    .join(", ");
}

