import Link from "next/link";
import { Chevron } from "@/components/patient/Chevron";
import { ThemeToggle } from "@/components/ThemeToggle";
import { weekTable } from "@/lib/hours-display";
import { getClinicInfo, nextFreeTimes } from "@/lib/services/clinic";
import { formatDate, todayLocal, weekdayOf } from "@/lib/time";

export const dynamic = "force-dynamic"; // hours, doctors and free times come from the database

const SPECIALTY: Record<string, string> = {
  "General Physician": "General physician",
  Pediatrician: "Child doctor",
  Dermatologist: "Skin doctor",
};

export default async function Home() {
  const info = await getClinicInfo();
  const board = await nextFreeTimes(info);
  const today = todayLocal();
  const hours = weekTable(info.hours);
  const todayName = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][weekdayOf(today)];
  const todayHours = hours.find((h) => h.day === todayName)?.text ?? "Closed";

  return (
    <>
      <header className="letterhead">
        <div className="letterhead-inner">
          <div className="letterhead-top">
            <h1>{info.name}</h1>
            <div className="header-actions" style={{ paddingBottom: 4 }}>
              <ThemeToggle />
              <Link href="/login" style={{ fontSize: "0.95rem" }}>Staff</Link>
            </div>
          </div>
          <p>
            {info.address}. Phone <a href={`tel:${info.phone.replace(/\s/g, "")}`}>{info.phone}</a>
          </p>
          <p className="open-now">{todayHours === "Closed" ? "Closed today" : `Open today, ${todayHours}`}</p>
        </div>
      </header>

      <main className="patient-main wide">
        <div className="home-grid">
          <section className="board" aria-labelledby="board-h">
            <div className="board-head">
              <h2 id="board-h">Next free times</h2>
              <span className="board-date">{formatDate(today).replace(/, \d{4}$/, "")}</span>
            </div>
            {board.map((d) => (
              <Link key={d.id} href={`/book?doctor=${d.id}`} className="board-row">
                <div>
                  <span className="board-name">{d.name}</span>
                  <span className="board-meta">{SPECIALTY[d.specialty] ?? d.specialty}, ₹{d.feeInr}</span>
                  <span className="board-go">Book with {d.name.replace(/^Dr\. (\w+).*/, "Dr. $1")} <Chevron /></span>
                </div>
                <div className="board-when">
                  <small>{d.label}</small>
                  <span className={d.today ? "big-num" : "big-num dim"}>{d.value}</span>
                </div>
              </Link>
            ))}
            <p className="board-foot">Tap a doctor to see all their open times.</p>
          </section>

          <div className="home-side">
            <div>
              <Link href="/book" className="btn btn-big">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4M12 13v5M9.5 15.5h5" />
                </svg>
                Book an appointment
              </Link>
              <span className="btn-sub">Takes about a minute. No sign-up.</span>
            </div>

            <nav className="paper margin-line ruled-nav" aria-label="Other options">
              <Link href="/chat"><span>Chat with us</span><Chevron /></Link>
              <Link href="/manage"><span>Change or cancel a booking</span><Chevron /></Link>
              <Link href="/faq"><span>Questions and answers</span><Chevron /></Link>
              <Link href="/callback"><span>Ask the clinic to call me</span><Chevron /></Link>
            </nav>

            <section aria-labelledby="hours-h">
              <h2 id="hours-h">Opening hours</h2>
              <div className="paper margin-line ruled" style={{ padding: "0 16px 0 44px" }}>
                <table className="hours">
                  <tbody>
                    {hours.map((r) => (
                      <tr key={r.day} className={r.day === todayName ? "today" : undefined}>
                        <th scope="row">{r.day}</th>
                        <td>{r.text}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </div>
      </main>
    </>
  );
}
