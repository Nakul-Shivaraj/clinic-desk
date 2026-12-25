import Link from "next/link";
import { Band } from "@/components/patient/Band";
import { listPublicFaqs } from "@/lib/services/clinic";

export const dynamic = "force-dynamic"; // staff edit these on the Setup page

export default async function FaqPage() {
  const faqs = await listPublicFaqs();
  return (
    <>
      <Band title="Questions and answers" sub="Parking, payment, what to bring, our doctors and more." />
      <main className="patient-main">
        <div className="paper margin-line faq-list">
          {faqs.map((f) => (
            <details key={f.id}>
              <summary>{f.question}</summary>
              <p>{f.answer}</p>
            </details>
          ))}
        </div>
        <p className="hint" style={{ marginTop: 18 }}>
          Didn’t find it? <Link href="/chat">Ask in the chat</Link> or <Link href="/callback">ask the clinic to call you</Link>.
        </p>
      </main>
    </>
  );
}
