"use client";
// Reception: book for someone on the phone or at the desk. Same booking rules as patients,
// but no email code (staff confirm details with the person directly).
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { BookingSummary } from "@/components/patient/BookingSummary";
import { SlotPicker } from "@/components/patient/SlotPicker";
import { callApi, type PublicBooking, type SlotDTO } from "@/lib/client-api";
import { formatBookingCode } from "@/lib/code";

type Doctor = { id: number; name: string; specialty: string };

export function StaffBookingForm({ doctors }: { doctors: Doctor[] }) {
  const router = useRouter();
  const [doctorId, setDoctorId] = useState<number | null>(null);
  const [slot, setSlot] = useState<SlotDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<PublicBooking | null>(null);
  const doctor = doctors.find((d) => d.id === doctorId);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!doctorId || !slot) return;
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    const r = await callApi<PublicBooking>("/api/staff/bookings", {
      doctorId,
      startsAt: slot.startsAt,
      patientName: f.get("patientName"),
      patientPhone: f.get("patientPhone"),
      patientEmail: f.get("patientEmail"),
    });
    setBusy(false);
    if (r.ok) {
      setDone(r.data);
      setSlot(null);
      router.refresh();
    } else if (r.code === "slot_unavailable") {
      setSlot(null);
      setNotice(r.error);
    } else setError(r.error);
  }

  if (done)
    return (
      <div className="staff-book">
        <p className="msg-ok" role="status">
          Booked {done.patientName}. Booking code <strong>{formatBookingCode(done.bookingCode)}</strong>. Read it out to them.
        </p>
        <button type="button" className="quiet" onClick={() => { setDone(null); setDoctorId(null); }}>Book another</button>
      </div>
    );

  return (
    <div className="staff-book">
      <label>
        Doctor
        <select value={doctorId ?? ""} onChange={(e) => { setDoctorId(Number(e.target.value) || null); setSlot(null); setNotice(null); }}>
          <option value="">Choose a doctor</option>
          {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}, {d.specialty}</option>)}
        </select>
      </label>
      {doctorId && !slot && <SlotPicker doctorId={doctorId} notice={notice} onPick={(s) => { setSlot(s); setNotice(null); }} />}
      {doctor && slot && (
        <form className="form" onSubmit={onSubmit}>
          <BookingSummary doctorName={doctor.name} startsAt={slot.startsAt} endsAt={slot.endsAt} />
          <label>Patient name <input name="patientName" required maxLength={80} autoComplete="off" /></label>
          <label>Mobile number <input name="patientPhone" type="tel" required placeholder="98450 12345" autoComplete="off" /></label>
          <label>Email (optional, for confirmation and reminder) <input name="patientEmail" type="email" autoComplete="off" /></label>
          {error && <p className="msg-error" role="alert">{error}</p>}
          <div className="form-actions">
            <button type="submit" disabled={busy}>{busy ? "Booking…" : "Book appointment"}</button>
            <button type="button" className="quiet" onClick={() => setSlot(null)}>Pick another time</button>
          </div>
        </form>
      )}
    </div>
  );
}
