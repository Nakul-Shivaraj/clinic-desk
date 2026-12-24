"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { BookingSummary, Slip, stampDate } from "@/components/patient/BookingSummary";
import { SlotPicker } from "@/components/patient/SlotPicker";
import { useStepFocus } from "@/components/patient/useStepFocus";
import { callApi, type PublicBooking, type SlotDTO } from "@/lib/client-api";
import { formatBookingCode } from "@/lib/code";
import { formatClock, formatDate, localDateOf } from "@/lib/time";

type Step = "find" | "view" | "pick" | "check-move" | "check-cancel" | "moved" | "cancelled";

const when = (iso: string) => `${formatDate(localDateOf(new Date(iso)))} at ${formatClock(new Date(iso))}`;

export function ManageFlow() {
  const [step, setStep] = useState<Step>("find");
  const [code, setCode] = useState("");
  const [phone, setPhone] = useState("");
  const [booking, setBooking] = useState<PublicBooking | null>(null);
  const [newSlot, setNewSlot] = useState<SlotDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [slotNotice, setSlotNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const heading = useStepFocus(step);

  function go(next: Step) {
    setError(null);
    setStep(next);
  }

  async function find(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await callApi<PublicBooking>("/api/bookings/find", { code, phone });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setBooking(r.data);
    go("view");
  }

  async function move() {
    if (!newSlot) return;
    setBusy(true);
    const r = await callApi<PublicBooking>("/api/bookings/reschedule", { code, phone, newStartsAt: newSlot.startsAt });
    setBusy(false);
    if (r.ok) {
      setBooking(r.data);
      return go("moved");
    }
    if (r.code === "slot_unavailable") {
      setSlotNotice(r.error);
      setNewSlot(null);
      return go("pick");
    }
    setError(r.error);
  }

  async function cancel() {
    setBusy(true);
    const r = await callApi<PublicBooking>("/api/bookings/cancel", { code, phone });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setBooking(r.data);
    go("cancelled");
  }

  const upcoming = booking && booking.status === "booked" && new Date(booking.startsAt) > new Date();

  return (
    <div className="flow">
      {step === "find" && (
        <section>
          <h2 ref={heading} tabIndex={-1}>Find your booking</h2>
          <form className="form" onSubmit={find}>
            <label>
              Booking code
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="ABC-123"
                autoCapitalize="characters"
                autoComplete="off"
                maxLength={12}
                required
              />
            </label>
            <label>
              Mobile number used to book
              <input value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" inputMode="tel" autoComplete="tel" required />
            </label>
            {error && <p className="msg-error" role="alert">{error}</p>}
            <div className="form-actions">
              <button type="submit" disabled={busy}>{busy ? "Finding…" : "Find booking"}</button>
            </div>
          </form>
          <p className="hint">Lost your code? <Link href="/callback">Ask the clinic to call you</Link>.</p>
        </section>
      )}

      {step === "view" && booking && (
        <section>
          <h2 ref={heading} tabIndex={-1}>Booking {formatBookingCode(booking.bookingCode)}</h2>
          {booking.status === "cancelled" && <p className="status-note">This booking is cancelled.</p>}
          <Slip label="Booking details" stamp={booking.status === "cancelled" ? { text: "CANCELLED", cancelled: true } : undefined}>
            <BookingSummary {...booking} />
          </Slip>
          {error && <p className="msg-error" role="alert">{error}</p>}
          {upcoming ? (
            <div className="form-actions">
              <button type="button" onClick={() => { setSlotNotice(null); go("pick"); }}>Change time</button>
              <button type="button" className="danger" style={{ minHeight: 48 }} onClick={() => go("check-cancel")}>Cancel booking</button>
            </div>
          ) : (
            booking.status === "booked" && <p className="hint">This appointment time has passed, so it can’t be changed here.</p>
          )}
        </section>
      )}

      {step === "pick" && booking && (
        <section>
          <h2 ref={heading} tabIndex={-1}>Choose a new time with {booking.doctorName}</h2>
          <SlotPicker
            doctorId={booking.doctorId}
            notice={slotNotice}
            onPick={(s) => {
              setNewSlot(s);
              go("check-move");
            }}
          />
          <button type="button" className="quiet back" onClick={() => go("view")}>Back</button>
        </section>
      )}

      {step === "check-move" && booking && newSlot && (
        <section>
          <h2 ref={heading} tabIndex={-1}>Move your appointment?</h2>
          <p>From <strong>{when(booking.startsAt)}</strong></p>
          <p>To <strong>{when(newSlot.startsAt)}</strong> with {booking.doctorName}</p>
          {error && <p className="msg-error" role="alert">{error}</p>}
          <div className="form-actions">
            <button type="button" onClick={move} disabled={busy}>{busy ? "Moving…" : "Confirm new time"}</button>
            <button type="button" className="quiet" onClick={() => go("pick")} disabled={busy}>Back</button>
          </div>
        </section>
      )}

      {step === "check-cancel" && booking && (
        <section>
          <h2 ref={heading} tabIndex={-1}>Cancel this appointment?</h2>
          <p><strong>{when(booking.startsAt)}</strong> with {booking.doctorName}</p>
          {error && <p className="msg-error" role="alert">{error}</p>}
          <div className="form-actions">
            <button type="button" className="danger" onClick={cancel} disabled={busy}>{busy ? "Cancelling…" : "Yes, cancel it"}</button>
            <button type="button" className="quiet" onClick={() => go("view")} disabled={busy}>Keep my booking</button>
          </div>
        </section>
      )}

      {step === "moved" && booking && (
        <section>
          <h2 ref={heading} tabIndex={-1}>Your appointment is moved</h2>
          <Slip label="Appointment slip" stamp={{ text: "MOVED", date: stampDate(booking.startsAt) }}>
            <span className="slip-label">Booking code, unchanged</span>
            <span className="code">{formatBookingCode(booking.bookingCode)}</span>
            <BookingSummary {...booking} />
          </Slip>
          <div className="form-actions" style={{ marginTop: 22 }}>
            <Link href="/" className="btn quiet">Back to home</Link>
          </div>
        </section>
      )}

      {step === "cancelled" && booking && (
        <section>
          <h2 ref={heading} tabIndex={-1}>Your appointment is cancelled</h2>
          <Slip label="Cancelled booking" stamp={{ text: "CANCELLED", cancelled: true }}>
            <p style={{ margin: "10px 0", fontWeight: 600 }}>{when(booking.startsAt)} with {booking.doctorName} is now free for someone else.</p>
          </Slip>
          <div className="form-actions" style={{ marginTop: 22 }}>
            <Link href="/book" className="btn">Book a new time</Link>
            <Link href="/" className="btn quiet">Back to home</Link>
          </div>
        </section>
      )}
    </div>
  );
}
