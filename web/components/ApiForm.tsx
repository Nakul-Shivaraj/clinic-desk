"use client";
// A plain <form> that sends its fields as JSON to one of our API routes,
// shows the error message if any, and refreshes the page data on success.
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";

export function ApiForm(props: {
  action: string;
  method?: "POST" | "PUT" | "PATCH";
  submitLabel: string;
  successText?: string;
  resetOnSuccess?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(props.action, {
        method: props.method ?? "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ ok: false, text: data.error ?? "Couldn't save. Try again." });
        return;
      }
      if (props.resetOnSuccess) form.reset();
      setMessage({ ok: true, text: props.successText ?? "Saved." });
      router.refresh();
    } catch {
      setMessage({ ok: false, text: "Network error. Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className={props.className ?? "form"}>
      {props.children}
      <div className="form-actions">
        <button type="submit" disabled={busy}>
          {busy ? "Saving…" : props.submitLabel}
        </button>
        {message && (
          <span role="status" className={message.ok ? "msg-ok" : "msg-error"}>
            {message.text}
          </span>
        )}
      </div>
    </form>
  );
}
