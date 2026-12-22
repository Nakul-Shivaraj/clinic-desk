import Link from "next/link";

export default function PatientLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="patient">
      <header className="patient-top">
        <Link href="/" className="brand">Sunrise Family Clinic</Link>
      </header>
      <main className="patient-main">{children}</main>
      <footer className="patient-foot">
        <p className="emergency">
          Medical emergency? Call <a href="tel:112">112</a> or go to the nearest emergency room.
        </p>
        <p>This site books appointments only. It can’t give medical advice; please ask the doctor.</p>
        <p className="fine-print">
          Demo project. All names and numbers are fake. <Link href="/login">Staff login</Link>
        </p>
      </footer>
    </div>
  );
}
