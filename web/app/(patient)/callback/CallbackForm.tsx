"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { callApi } from "@/lib/client-api";

export function CallbackForm() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await callApi("/api/callbacks", Object.fromEntries(new FormData(e.currentTarget)));
    setBusy(false);
    if (r.ok) setSent(true);
    else setError(r.error);
  }

  if (sent)
    return (
      <section className="done" aria-live="polite">
        <h2>Request sent</h2>
        <p>The clinic will call you back during opening hours.</p>
        <Link href="/" className="button-link">Back to home</Link>
      </section>
    );

  return (
    <form className="form" onSubmit={onSubmit}>
      <label>
        Your name
        <input name="patientName" autoComplete="name" maxLength={80} required />
      </label>
      <label>
        Mobile number
        <input name="patientPhone" type="tel" inputMode="tel" autoComplete="tel" placeholder="98450 12345" required />
      </label>
      <label>
        What is it about?
        <textarea name="reason" rows={3} maxLength={500} required placeholder="e.g. I lost my booking code" />
      </label>
      {error && <p className="msg-error" role="alert">{error}</p>}
      <div className="form-actions">
        <button type="submit" disabled={busy}>{busy ? "Sending…" : "Send request"}</button>
      </div>
    </form>
  );
}
