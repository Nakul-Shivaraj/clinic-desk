import { redirect } from "next/navigation";
import { ApiButton } from "@/components/ApiButton";
import { ApiForm } from "@/components/ApiForm";
import { getCurrentUser } from "@/lib/auth";
import { hoursToText } from "@/lib/hours-text";
import { listDoctorsWithHours, listExceptions, listFaqs, listStaff } from "@/lib/services/admin";
import { formatDate, todayLocal } from "@/lib/time";

const ROLE_LABEL = { admin: "Admin", receptionist: "Reception", doctor: "Doctor" } as const;

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/dashboard");

  const [doctors, exceptions, staff, faqList] = await Promise.all([
    listDoctorsWithHours({ includeInactive: true }),
    listExceptions(user, todayLocal()),
    listStaff(user),
    listFaqs(user),
  ]);
  const doctorName = (id: number | null) => doctors.find((d) => d.id === id)?.name ?? "Whole clinic";

  return (
    <>
      <section aria-labelledby="doc-h" style={{ marginTop: -8 }}>
        <h2 id="doc-h">Doctors and weekly hours</h2>
        <p className="hint">One day per line, for example <code>Mon 09:00-13:00, 17:00-20:00</code>. Times are clinic time.</p>
        <div className="doctor-grid">
          {doctors.map((d) => (
            <article key={d.id} className={d.active ? "paper doctor" : "paper doctor inactive"}>
              <h3>{d.name}</h3>
              <ApiForm action={`/api/doctors/${d.id}`} method="PATCH" submitLabel="Save details" className="form compact">
                <label>Specialty <input name="specialty" defaultValue={d.specialty} required /></label>
                <label>Fee (₹) <input name="feeInr" type="number" min={0} defaultValue={d.feeInr} required /></label>
                <label>Slot length (min) <input name="slotMinutes" type="number" min={5} max={120} defaultValue={d.slotMinutes} required /></label>
                <label>
                  Taking bookings
                  <select name="active" defaultValue={String(d.active)}>
                    <option value="true">Yes</option>
                    <option value="false">No</option>
                  </select>
                </label>
              </ApiForm>
              <ApiForm action={`/api/doctors/${d.id}/hours`} method="PUT" submitLabel="Save hours" className="form compact">
                <label>
                  Weekly hours
                  <textarea name="hours" rows={5} defaultValue={hoursToText(d.hours)} />
                </label>
              </ApiForm>
            </article>
          ))}
        </div>
        <details>
          <summary>Add a doctor</summary>
          <ApiForm action="/api/doctors" submitLabel="Add doctor" resetOnSuccess successText="Doctor added. Now set their hours.">
            <label>Name <input name="name" required /></label>
            <label>Specialty <input name="specialty" required /></label>
            <label>Fee (₹) <input name="feeInr" type="number" min={0} required /></label>
            <label>Slot length (min) <input name="slotMinutes" type="number" min={5} max={120} defaultValue={15} required /></label>
          </ApiForm>
        </details>
      </section>

      <section aria-labelledby="ex-h" className="panel" style={{ marginTop: 28 }}>
        <h2 id="ex-h">Holidays, leave and changed hours</h2>
        <p className="hint">Existing bookings are never cancelled automatically. Clashing ones show up on the Bookings page for reception to call.</p>
        {exceptions.length === 0 ? (
          <p className="empty">No upcoming changes to the normal schedule.</p>
        ) : (
          <ul className="plain-list">
            {exceptions.map((e) => (
              <li key={e.id}>
                <span>
                  <strong>{formatDate(e.date)}</strong>: {doctorName(e.doctorId)},{" "}
                  {e.kind === "closed" ? "closed" : `open ${e.startsAt?.slice(0, 5)}–${e.endsAt?.slice(0, 5)} only`}
                  {e.note ? ` (${e.note})` : ""}
                </span>
                <ApiButton url={`/api/exceptions/${e.id}`} method="DELETE" label="Remove" confirmText="Remove this change?" />
              </li>
            ))}
          </ul>
        )}
        <ApiForm action="/api/exceptions" submitLabel="Add change" resetOnSuccess successText="Added.">
          <label>Date <input name="date" type="date" min={todayLocal()} required /></label>
          <label>
            Who
            <select name="doctorId" defaultValue="">
              <option value="">Whole clinic</option>
              {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </label>
          <label>
            What
            <select name="kind" defaultValue="closed">
              <option value="closed">Closed / on leave</option>
              <option value="changed_hours">Different hours</option>
            </select>
          </label>
          <label>From (only for different hours) <input name="startsAt" type="time" /></label>
          <label>To <input name="endsAt" type="time" /></label>
          <label>Note <input name="note" placeholder="e.g. Diwali" maxLength={200} /></label>
        </ApiForm>
      </section>

      <section aria-labelledby="faq-h" className="panel" style={{ marginTop: 28 }}>
        <h2 id="faq-h">Chat answers (FAQs)</h2>
        <p className="hint">
          The chat answers questions like parking, payment or a doctor’s background only from these. Keep hours, fees and
          times out of here; the chat reads those from the schedule. After you save, the chat re-reads the answer within a minute.
        </p>
        <ul className="plain-list">
          {faqList.map((f) => (
            <li key={f.id} style={{ display: "block" }}>
              <ApiForm action={`/api/faqs/${f.id}`} method="PATCH" submitLabel="Save" className="form compact">
                <label>Question <input name="question" defaultValue={f.question} required maxLength={200} /></label>
                <label>Answer <textarea name="answer" defaultValue={f.answer} rows={3} required maxLength={1000} /></label>
                <label>
                  Used by the chat
                  <select name="active" defaultValue={String(f.active)}>
                    <option value="true">Yes</option>
                    <option value="false">No, hidden</option>
                  </select>
                </label>
                <span className="hint">{f.ready ? "Ready for the chat" : "Being read by the chat (takes up to a minute)"}</span>
              </ApiForm>
              <ApiButton url={`/api/faqs/${f.id}`} method="DELETE" label="Delete" confirmText="Delete this FAQ?" />
            </li>
          ))}
        </ul>
        <details>
          <summary>Add a chat answer</summary>
          <ApiForm action="/api/faqs" submitLabel="Add answer" resetOnSuccess successText="Added. The chat will read it within a minute.">
            <label>Question <input name="question" required maxLength={200} placeholder="e.g. Is there a pharmacy nearby?" /></label>
            <label>Answer <textarea name="answer" rows={3} required maxLength={1000} /></label>
          </ApiForm>
        </details>
      </section>

      <section aria-labelledby="staff-h" className="panel" style={{ marginTop: 28 }}>
        <h2 id="staff-h">Staff logins</h2>
        <ul className="plain-list">
          {staff.map((s) => (
            <li key={s.id}>
              <span>
                <strong>{s.name}</strong> {s.email} <span className="role-tag">{ROLE_LABEL[s.role]}</span>
                {!s.active && " (disabled)"}
              </span>
            </li>
          ))}
        </ul>
        <details>
          <summary>Add a staff login</summary>
          <ApiForm action="/api/staff" submitLabel="Add login" resetOnSuccess successText="Login created.">
            <label>Name <input name="name" required /></label>
            <label>Email <input name="email" type="email" required /></label>
            <label>Password (10+ characters) <input name="password" type="password" minLength={10} required autoComplete="new-password" /></label>
            <label>
              Role
              <select name="role" defaultValue="receptionist">
                <option value="receptionist">Reception</option>
                <option value="doctor">Doctor</option>
                <option value="admin">Admin</option>
              </select>
            </label>
            <label>
              Doctor (only for doctor logins)
              <select name="doctorId" defaultValue="">
                <option value="">None</option>
                {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </label>
          </ApiForm>
        </details>
      </section>
    </>
  );
}
