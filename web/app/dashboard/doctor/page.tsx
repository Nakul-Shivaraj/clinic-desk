import { redirect } from "next/navigation";
import { AppointmentTable } from "@/components/AppointmentTable";
import { DayPicker } from "@/components/DayPicker";
import { getCurrentUser } from "@/lib/auth";
import { listAppointmentsForDay } from "@/lib/services/appointments-staff";
import { isValidDate, todayLocal } from "@/lib/time";

export default async function DoctorPage(props: { searchParams: Promise<{ date?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "doctor") redirect("/dashboard");

  const sp = await props.searchParams;
  const today = todayLocal();
  const date = sp.date && isValidDate(sp.date) ? sp.date : today;
  // The service forces this to the logged-in doctor's own bookings.
  const appts = await listAppointmentsForDay(user, { date });

  return (
    <section aria-label="My schedule" className="panel">
      <DayPicker path="/dashboard/doctor" date={date} today={today} />
      <AppointmentTable rows={appts} empty="No patients booked on this day." />
    </section>
  );
}
