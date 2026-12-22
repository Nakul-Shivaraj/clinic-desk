import { getClinicInfo } from "@/lib/services/clinic";
import { workingDays } from "@/lib/hours-display";
import { BookingFlow } from "./BookingFlow";

export const dynamic = "force-dynamic";

export default async function BookPage() {
  const info = await getClinicInfo();
  const doctors = info.doctors.map((d) => ({
    id: d.id,
    name: d.name,
    specialty: d.specialty,
    feeInr: d.feeInr,
    days: workingDays(d.hours),
  }));
  return (
    <>
      <h1>Book an appointment</h1>
      <BookingFlow doctors={doctors} />
    </>
  );
}
