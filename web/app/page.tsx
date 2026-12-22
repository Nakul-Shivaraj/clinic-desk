import Link from "next/link";

// Patient booking screens arrive in Step 2.
export default function Home() {
  return (
    <main className="narrow">
      <h1>Sunrise Family Clinic</h1>
      <p>Online booking for patients is coming soon.</p>
      <p>
        <Link href="/login">Staff login</Link>
      </p>
      <p className="fine-print">Demo project. All names and numbers are fake.</p>
    </main>
  );
}
