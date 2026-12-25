import type { ReactNode } from "react";
import { formatMobile } from "@/lib/phone";
import { formatClock, formatDate, localDateOf } from "@/lib/time";

// Read-back of booking details, written on a ruled slip. Works in server and client components.
export function BookingSummary(props: {
  doctorName: string;
  specialty?: string;
  feeInr?: number;
  startsAt: string | Date;
  endsAt: string | Date;
  patientName?: string;
  patientPhone?: string;
  patientEmail?: string;
}) {
  const start = new Date(props.startsAt);
  const end = new Date(props.endsAt);
  const rows: [string, string][] = [
    ["Doctor", props.doctorName + (props.specialty ? `, ${props.specialty}` : "")],
    ["Date", formatDate(localDateOf(start))],
    ["Time", `${formatClock(start)} to ${formatClock(end)}`],
  ];
  if (props.feeInr !== undefined) rows.push(["Fee", `₹${props.feeInr}, paid at the clinic`]);
  if (props.patientName) rows.push(["Patient", props.patientName]);
  if (props.patientPhone) rows.push(["Phone", formatMobile(props.patientPhone)]);
  if (props.patientEmail) rows.push(["Email", props.patientEmail]);
  return (
    <dl className="summary">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A paper slip with ruled lines and a red margin. `stamp` adds a rubber stamp in the corner. */
export function Slip(props: { children: ReactNode; stamp?: { text: string; date?: string; cancelled?: boolean }; label?: string }) {
  return (
    <section className={props.stamp ? "paper margin-line ruled slip has-stamp" : "paper margin-line ruled slip"} aria-label={props.label}>
      {props.children}
      {props.stamp && (
        <div className={props.stamp.cancelled ? "stamp cancelled" : "stamp"} aria-hidden="true">
          <span>
            {props.stamp.text}
            {props.stamp.date && <small>{props.stamp.date}</small>}
          </span>
        </div>
      )}
    </section>
  );
}

export function stampDate(at: string | Date): string {
  return formatDate(localDateOf(new Date(at))).replace(/^\w+, /, "").toUpperCase();
}
