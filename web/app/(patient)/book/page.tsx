import { getClinicInfo } from "@/lib/services/clinic";
import { workingDays } from "@/lib/hours-display";
import { Band } from "@/components/patient/Band";
import { BookingFlow } from "./BookingFlow";

export const dynamic = "force-dynamic";

export default async function BookPage(props: { searchParams: Promise<{ doctor?: string }> }) {
  const { doctor } = await props.searchParams;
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
      <Band title="Book an appointment" sub="Pick a doctor and a time. It takes about a minute." />
      <main className="patient-main">
        <BookingFlow doctors={doctors} initialDoctorId={Number(doctor) || undefined} />
      </main>
    </>
  );
}
