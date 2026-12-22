import Link from "next/link";
import { prettyTime, weekTable, workingDays } from "@/lib/hours-display";
import { getClinicInfo } from "@/lib/services/clinic";

export const dynamic = "force-dynamic"; // hours and doctors come from the database

export default async function Home() {
  const info = await getClinicInfo();
  return (
    <>
      <section className="hero">
        <h1>{info.name}</h1>
        <p>{info.address}</p>
        <p>
          Phone: <a href={`tel:${info.phone.replace(/\s/g, "")}`}>{info.phone}</a>
        </p>
        <nav className="actions" aria-label="What would you like to do?">
          <Link href="/book" className="button-link primary">Book an appointment</Link>
          <Link href="/chat" className="button-link">Chat with us</Link>
          <Link href="/manage" className="button-link">Change or cancel a booking</Link>
          <Link href="/callback" className="button-link">Ask the clinic to call me</Link>
        </nav>
      </section>

      <section aria-labelledby="hours-h">
        <h2 id="hours-h">Opening hours</h2>
        <table className="hours">
          <tbody>
            {weekTable(info.hours).map((r) => (
              <tr key={r.day}>
                <th scope="row">{r.day}</th>
                <td>{r.text}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section aria-labelledby="docs-h">
        <h2 id="docs-h">Our doctors</h2>
        <ul className="doctor-list">
          {info.doctors.map((d) => (
            <li key={d.id}>
              <strong>{d.name}</strong>
              <span>{d.specialty}</span>
              <span>Fee ₹{d.feeInr}</span>
              <span>
                {workingDays(d.hours)}
                {d.hours[0] ? `, from ${prettyTime(Math.min(...d.hours.map((h) => h.window.start)))}` : ""}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
