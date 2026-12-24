"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function ApiButton(props: {
  url: string;
  method?: "POST" | "DELETE";
  label: string;
  confirmText?: string;
  variant?: "quiet" | "danger" | "primary";
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onClick() {
    if (props.confirmText && !window.confirm(props.confirmText)) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(props.url, { method: props.method ?? "POST" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "That didn't work.");
        return;
      }
      router.refresh();
    } catch {
      setError("Network error.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="api-button">
      <button type="button" className={props.variant === "primary" ? undefined : props.variant ?? "quiet"} onClick={onClick} disabled={busy}>
        {busy ? "…" : props.label}
      </button>
      {error && <span className="msg-error">{error}</span>}
    </span>
  );
}
