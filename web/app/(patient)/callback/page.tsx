import { Band } from "@/components/patient/Band";
import { CallbackForm } from "./CallbackForm";

export default function CallbackPage() {
  return (
    <>
      <Band title="Ask us to call you" sub="Staff call back during opening hours. Questions about health or medicines are answered on the call." />
      <main className="patient-main">
        <CallbackForm />
      </main>
    </>
  );
}
