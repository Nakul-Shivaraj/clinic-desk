"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { BookingSummary, Slip, stampDate } from "@/components/patient/BookingSummary";
import { BookingTour, useTour } from "@/components/patient/BookingTour";
import { SlotPicker } from "@/components/patient/SlotPicker";
import { useStepFocus } from "@/components/patient/useStepFocus";
import { callApi, type PublicBooking, type SlotDTO } from "@/lib/client-api";
import { formatBookingCode } from "@/lib/code";
import { normalizeIndianMobile } from "@/lib/phone";

type Doctor = { id: number; name: string; specialty: string; feeInr: number; days: string };
type Step = "doctor" | "time" | "details" | "check" | "done";

const SPECIALTY: Record<string, string> = {
  "General Physician": "General physician",
  Pediatrician: "Child doctor",
  Dermatologist: "Skin doctor",
};

export function BookingFlow({ doctors, initialDoctorId }: { doctors: Doctor[]; initialDoctorId?: number }) {
  // Coming from a doctor on the home page board: start at their times.
  const preset = doctors.find((d) => d.id === initialDoctorId) ?? null;
  const [step, setStep] = useState<Step>(preset ? "time" : "doctor");
  const [doctor, setDoctor] = useState<Doctor | null>(preset);
  const [slot, setSlot] = useState<SlotDTO | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [slotNotice, setSlotNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [booking, setBooking] = useState<PublicBooking | null>(null);
  const heading = useStepFocus(step);
  const tour = useTour();

  function go(next: Step) {
    setError(null);
    setStep(next);
  }

  async function sendCode(): Promise<boolean> {
    setBusy(true);
    const r = await callApi<{ sent: boolean; devCode?: string }>("/api/verify/start", { email });
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      return false;
    }
    setDevCode(r.data.devCode ?? null);
    setCode("");
    return true;
  }

  async function onDetails(e: FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) return setError("Please enter the patient’s name.");
    const p = normalizeIndianMobile(phone);
    if (!p) return setError("Please enter a 10-digit Indian mobile number, like 98450 12345.");
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email.trim())) return setError("Please enter a valid email address.");
    setPhone(p);
    setError(null);
    if (await sendCode()) go("check");
  }

  async function confirm() {
    if (!doctor || !slot) return;
    setBusy(true);
    setError(null);
    const r = await callApi<PublicBooking>("/api/bookings", {
      doctorId: doctor.id,
      startsAt: slot.startsAt,
      patientName: name,
      patientPhone: phone,
      patientEmail: email,
      emailCode: code,
    });
    setBusy(false);
    if (r.ok) {
      setBooking(r.data);
      go("done");
    } else if (r.code === "slot_unavailable") {
      // The slot was taken meanwhile: pick again, keep name and phone.
      setSlot(null);
      setSlotNotice(r.error);
      go("time");
    } else {
      setError(r.error);
    }
  }

  return (
    <div className="flow">
      {tour.active && step !== "done" && <BookingTour key={String(tour.active)} step={step} onFinish={tour.finish} />}
      {step !== "done" && !tour.active && (
        <button type="button" className="plain tour-replay" onClick={tour.replay}>Show me how</button>
      )}
      {step !== "done" && (
        <ol className="steps" aria-label="Progress">
          {(["doctor", "time", "details", "check"] as const).map((s, i) => (
            <li key={s} aria-current={s === step ? "step" : undefined}>
              {i + 1}. {{ doctor: "Doctor", time: "Time", details: "Your details", check: "Confirm" }[s]}
            </li>
          ))}
        </ol>
      )}

      {step === "doctor" && (
        <section>
          <h2 ref={heading} tabIndex={-1}>Choose a doctor</h2>
          <div className="choice-list">
            {doctors.map((d) => (
              <button
                key={d.id}
                type="button"
                className="choice"
                onClick={() => {
                  setDoctor(d);
                  setSlotNotice(null);
                  go("time");
                }}
              >
                <strong>{d.name}</strong>
                <span>{SPECIALTY[d.specialty] ?? d.specialty}, ₹{d.feeInr}</span>
                <small>{d.days}</small>
              </button>
            ))}
          </div>
        </section>
      )}

      {step === "time" && doctor && (
        <section>
          <h2 ref={heading} tabIndex={-1}>Pick a time with {doctor.name}</h2>
          <SlotPicker
            doctorId={doctor.id}
            notice={slotNotice}
            onPick={(s) => {
              setSlot(s);
              setSlotNotice(null);
              go("details");
            }}
          />
          <button type="button" className="quiet back" onClick={() => go("doctor")}>Choose another doctor</button>
        </section>
      )}

      {step === "details" && (
        <section>
          <h2 ref={heading} tabIndex={-1}>Your details</h2>
          <form className="form" onSubmit={onDetails} noValidate>
            <label>
              Patient name
              <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} required />
            </label>
            <label>
              Mobile number
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="98450 12345"
                required
              />
            </label>
            <label>
              Email
              <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="email" placeholder="you@example.com" required />
              <span className="hint" style={{ fontWeight: 400 }}>We’ll email you a code to confirm, then your booking and a reminder.</span>
            </label>
            {error && <p className="msg-error" role="alert">{error}</p>}
            <div className="form-actions">
              <button type="submit" disabled={busy}>{busy ? "Sending code…" : "Next"}</button>
              <button type="button" className="quiet" onClick={() => go("time")}>Back</button>
            </div>
          </form>
        </section>
      )}

      {step === "check" && doctor && slot && (
        <section>
          <h2 ref={heading} tabIndex={-1}>Please check your booking</h2>
          <Slip label="Booking details">
            <BookingSummary
              doctorName={doctor.name}
              specialty={SPECIALTY[doctor.specialty]?.toLowerCase() ?? doctor.specialty}
              feeInr={doctor.feeInr}
              startsAt={slot.startsAt}
              endsAt={slot.endsAt}
              patientName={name}
              patientPhone={phone}
              patientEmail={email}
            />
          </Slip>
          <form className="form" onSubmit={(e) => { e.preventDefault(); confirm(); }} style={{ marginTop: 20 }}>
            <label>
              Code from your email
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="6 digits"
                style={{ fontSize: "1.4rem", letterSpacing: "0.3em", maxWidth: "12rem" }}
                required
              />
            </label>
            <p className="hint" style={{ margin: 0 }}>
              Sent to {email.replace(/^(.{2}).*@/, "$1***@")}. It works for 10 minutes. Not there? Check spam, or{" "}
              <button type="button" className="plain" onClick={() => sendCode()} disabled={busy}>send a new code</button>
            </p>
            {devCode && <p className="hint" role="status">Test mode (no email is sent): your code is <strong>{devCode}</strong></p>}
          </form>
          {error && <p className="msg-error" role="alert">{error}</p>}
          <div className="form-actions" style={{ marginTop: 12 }}>
            <button type="button" onClick={confirm} disabled={busy || code.length !== 6}>
              {busy ? "Booking…" : "Confirm booking"}
            </button>
            <button type="button" className="quiet" onClick={() => go("details")} disabled={busy}>
              Change details
            </button>
          </div>
        </section>
      )}

      {step === "done" && booking && (
        <section>
          <h2 ref={heading} tabIndex={-1}>You’re booked</h2>
          <p className="muted" style={{ marginTop: 0 }}>Keep this slip. Your code and mobile number let you change or cancel.</p>
          <Slip label="Appointment slip" stamp={{ text: "BOOKED", date: stampDate(booking.startsAt) }}>
            <span className="slip-label">Booking code</span>
            <span className="code" aria-label={`Booking code ${booking.bookingCode.split("").join(" ")}`}>
              {formatBookingCode(booking.bookingCode)}
            </span>
            <BookingSummary
              doctorName={booking.doctorName}
              feeInr={booking.feeInr}
              startsAt={booking.startsAt}
              endsAt={booking.endsAt}
              patientName={booking.patientName}
            />
          </Slip>
          <div className="form-actions" style={{ marginTop: 22 }}>
            <Link href="/" className="btn quiet">Back to home</Link>
            <Link href="/manage">Change or cancel this booking</Link>
          </div>
        </section>
      )}
    </div>
  );
}
