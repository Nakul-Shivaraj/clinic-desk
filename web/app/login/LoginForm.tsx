"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type Demo = { accounts: { label: string; email: string }[]; password: string } | null;

export function LoginForm({ demo }: { demo: Demo }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function logIn(em: string, pw: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: em, password: pw }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Couldn't log in.");
        return;
      }
      router.push(data.redirectTo);
      router.refresh();
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    logIn(email, password);
  }

  return (
    <>
      {demo && (
        <section className="paper margin-line demo-box" aria-labelledby="demo-h">
          <h2 id="demo-h">Try the demo</h2>
          <p>All data is fake and resets every night. Log in as:</p>
          <div className="form-actions">
            {demo.accounts.map((a) => (
              <button key={a.email} type="button" className="quiet" disabled={busy}
                onClick={() => { setEmail(a.email); setPassword(demo.password); logIn(a.email, demo.password); }}>
                {a.label}
              </button>
            ))}
          </div>
        </section>
      )}
      <form onSubmit={onSubmit} className="form">
        <label>
          Email
          <input name="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          Password
          <input name="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <div className="form-actions">
          <button type="submit" disabled={busy}>{busy ? "Logging in…" : "Log in"}</button>
          {error && <span role="alert" className="msg-error">{error}</span>}
        </div>
      </form>
    </>
  );
}
