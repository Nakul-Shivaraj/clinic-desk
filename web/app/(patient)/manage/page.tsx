import { Band } from "@/components/patient/Band";
import { ManageFlow } from "./ManageFlow";

export default function ManagePage() {
  return (
    <>
      <Band title="Change or cancel" sub="You need your booking code and the mobile number you booked with." />
      <main className="patient-main">
        <ManageFlow />
      </main>
    </>
  );
}
