import { redirect } from "next/navigation";
import { ApiButton } from "@/components/ApiButton";
import { AppointmentTable } from "@/components/AppointmentTable";
import { DayPicker } from "@/components/DayPicker";
import { getCurrentUser } from "@/lib/auth";
import { formatMobile } from "@/lib/phone";
import { BOOKING_STAFF } from "@/lib/roles";
import { listDoctorsWithHours } from "@/lib/services/admin";
import { listAppointmentsForDay, listFlaggedAppointments } from "@/lib/services/appointments-staff";
import { listOpenCallbacks } from "@/lib/services/callbacks";
import { formatClock, isValidDate, todayLocal } from "@/lib/time";

export default async function ReceptionPage(props: {
  searchParams: Promise<{ date?: string; doctorId?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!BOOKING_STAFF.includes(user.role)) redirect("/dashboard");

  const sp = await props.searchParams;
  const today = todayLocal();
  const date = sp.date && isValidDate(sp.date) ? sp.date : today;
  const doctorId = sp.doctorId ? Number(sp.doctorId) || undefined : undefined;

  const [appts, flagged, callbacks, doctors] = await Promise.all([
    listAppointmentsForDay(user, { date, doctorId }),
    listFlaggedAppointments(user),
    listOpenCallbacks(user),
    listDoctorsWithHours(),
  ]);
  const active = appts.filter((a) => a.status === "booked").length;

  return (
    <>
      {flagged.length > 0 && (
        <section className="alert-box" aria-labelledby="flagged-h">
          <h2 id="flagged-h">Call these patients: their booking no longer fits the schedule</h2>
          <p>A doctor’s leave, a closure or new hours now clash with these bookings. They are still booked until you cancel or move them.</p>
          <AppointmentTable rows={flagged} showDate showDoctor canCancel empty="" />
        </section>
      )}

      <section aria-label="Bookings for the day">
        <DayPicker path="/dashboard/reception" date={date} today={today} />
        <form method="get" className="filter">
          <input type="hidden" name="date" value={date} />
          <label>
            Doctor
            <select name="doctorId" defaultValue={doctorId ?? ""}>
              <option value="">All doctors</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </label>
          <button type="submit" className="quiet">Show</button>
          <span className="count">{active} booked</span>
        </form>
        <AppointmentTable rows={appts} showDoctor canCancel empty="No bookings on this day." />
      </section>

      <section aria-labelledby="cb-h">
        <h2 id="cb-h">Call-back list</h2>
        {callbacks.length === 0 ? (
          <p className="empty">No one is waiting for a call-back.</p>
        ) : (
          <ul className="callbacks">
            {callbacks.map((c) => (
              <li key={c.id}>
                <div>
                  <strong>{c.patientName}</strong>{" "}
                  <a href={`tel:+91${c.patientPhone}`} className="num">{formatMobile(c.patientPhone)}</a>
                  <p>{c.reason}</p>
                  <small>Asked at {formatClock(c.createdAt)} via {c.source}</small>
                </div>
                <ApiButton url={`/api/callbacks/${c.id}/done`} label="Mark as called" />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
