import { formatMobile } from "@/lib/phone";
import { formatClock, formatDate, localDateOf } from "@/lib/time";

// Read-back of booking details. Works in server and client components.
export function BookingSummary(props: {
  doctorName: string;
  specialty?: string;
  feeInr?: number;
  startsAt: string | Date;
  endsAt: string | Date;
  patientName?: string;
  patientPhone?: string;
}) {
  const start = new Date(props.startsAt);
  const end = new Date(props.endsAt);
  return (
    <dl className="summary">
      <dt>Doctor</dt>
      <dd>
        {props.doctorName}
        {props.specialty ? `, ${props.specialty}` : ""}
      </dd>
      <dt>Date</dt>
      <dd>{formatDate(localDateOf(start))}</dd>
      <dt>Time</dt>
      <dd>
        {formatClock(start)} – {formatClock(end)}
      </dd>
      {props.feeInr !== undefined && (
        <>
          <dt>Fee</dt>
          <dd>₹{props.feeInr}, paid at the clinic</dd>
        </>
      )}
      {props.patientName && (
        <>
          <dt>Patient</dt>
          <dd>{props.patientName}</dd>
        </>
      )}
      {props.patientPhone && (
        <>
          <dt>Phone</dt>
          <dd>{formatMobile(props.patientPhone)}</dd>
        </>
      )}
    </dl>
  );
}
