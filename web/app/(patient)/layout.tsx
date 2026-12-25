import Link from "next/link";
import { ChatWidget } from "@/components/patient/ChatWidget";

export default function PatientLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="patient">
      {children}
      <ChatWidget />
      <footer className="patient-foot">
        <div className="patient-foot-inner">
          <div className="emergency-row">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />
            </svg>
            <p><strong>Medical emergency?</strong> Call 112 or go to the nearest emergency room.</p>
            <a href="tel:112" className="call-btn">Call 112</a>
          </div>
          <p className="foot-note">
            This site books appointments only and can’t give medical advice. Demo project with fake names and numbers.{" "}
            <Link href="/login">Staff login</Link>
          </p>
        </div>
      </footer>
    </div>
  );
}
