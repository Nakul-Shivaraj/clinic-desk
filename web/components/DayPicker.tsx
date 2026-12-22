// Server component: plain links + a GET form, so it works without JavaScript.
import { addDays, formatDate } from "@/lib/time";

export function DayPicker({ path, date, today }: { path: string; date: string; today: string }) {
  return (
    <nav className="day-picker" aria-label="Choose day">
      <a href={`${path}?date=${addDays(date, -1)}`}>Previous day</a>
      <a href={`${path}?date=${today}`} aria-current={date === today ? "date" : undefined}>
        Today
      </a>
      <a href={`${path}?date=${addDays(date, 1)}`}>Next day</a>
      <form method="get" action={path}>
        <label>
          <span className="sr-only">Date</span>
          <input type="date" name="date" defaultValue={date} />
        </label>
        <button type="submit" className="quiet">Go</button>
      </form>
      <h2 className="day-title">{formatDate(date)}</h2>
    </nav>
  );
}
