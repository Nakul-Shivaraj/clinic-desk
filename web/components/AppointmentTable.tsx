import { ApiButton } from "@/components/ApiButton";
import { formatBookingCode } from "@/lib/code";
import { formatMobile } from "@/lib/phone";
import { formatClock, formatDate, localDateOf } from "@/lib/time";

export type ApptRow = {
  id: number;
  bookingCode: string;
  doctorName: string;
  patientName: string;
  patientPhone: string;
  startsAt: Date;
  endsAt: Date;
  status: "booked" | "cancelled";
  source: "button" | "chat" | "staff";
};

export function AppointmentTable(props: {
  rows: ApptRow[];
  showDoctor?: boolean;
  showDate?: boolean;
  canCancel?: boolean;
  empty: string;
}) {
  if (props.rows.length === 0) return <p className="empty">{props.empty}</p>;
  return (
    <div className="table-wrap">
      <table className="ledger">
        <thead>
          <tr>
            {props.showDate && <th>Date</th>}
            <th>Time</th>
            {props.showDoctor && <th>Doctor</th>}
            <th>Patient</th>
            <th>Phone</th>
            <th>Code</th>
            <th>Status</th>
            {props.canCancel && <th><span className="sr-only">Actions</span></th>}
          </tr>
        </thead>
        <tbody>
          {props.rows.map((a) => (
            <tr key={a.id} className={a.status === "cancelled" ? "row-cancelled" : undefined}>
              {props.showDate && <td>{formatDate(localDateOf(a.startsAt))}</td>}
              <td className="time">{formatClock(a.startsAt)}</td>
              {props.showDoctor && <td>{a.doctorName}</td>}
              <td>{a.patientName}</td>
              <td className="num">
                <a href={`tel:+91${a.patientPhone}`}>{formatMobile(a.patientPhone)}</a>
              </td>
              <td className="num" style={{ letterSpacing: "0.05em", fontWeight: 600 }}>{formatBookingCode(a.bookingCode)}</td>
              <td>
                <span className={`status status-${a.status}`}>
                  {a.status === "booked" ? "Booked" : "Cancelled"}
                </span>
              </td>
              {props.canCancel && (
                <td className="actions">
                  {a.status === "booked" && a.startsAt > new Date() && (
                    <ApiButton
                      url={`/api/appointments/${a.id}/cancel`}
                      label="Cancel"
                      variant="danger"
                      confirmText={`Cancel ${a.patientName}'s booking at ${formatClock(a.startsAt)}?`}
                    />
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
