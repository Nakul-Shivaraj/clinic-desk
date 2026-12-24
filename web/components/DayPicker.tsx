// Server component: plain links + a GET form, so it works without JavaScript.
import { addDays, formatDate } from "@/lib/time";

export function DayPicker({ path, date, today }: { path: string; date: string; today: string }) {
  return (
    <div className="day-bar">
      <h2>{formatDate(date)}</h2>
      <nav className="day-nav" aria-label="Choose day">
        <a href={`${path}?date=${addDays(date, -1)}`}>Previous</a>
        <a href={`${path}?date=${today}`} aria-current={date === today ? "date" : undefined}>Today</a>
        <a href={`${path}?date=${addDays(date, 1)}`}>Next</a>
        <form method="get" action={path}>
          <label>
            <span className="sr-only">Date</span>
            <input type="date" name="date" defaultValue={date} />
          </label>
          <button type="submit" className="quiet">Go</button>
        </form>
      </nav>
    </div>
  );
}
