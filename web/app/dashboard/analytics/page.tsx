import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { CALLBACK_LABELS, type CallbackCategory } from "@/lib/ml/callbackModel";
import { DAYS, getAnalytics } from "@/lib/services/analytics";
import { formatDate } from "@/lib/time";

export const dynamic = "force-dynamic";

const pct = (x: number) => `${Math.round(x * 100)}%`;

export default async function AnalyticsPage() {
  const user = await requireUser();
  if (user.role === "doctor") redirect("/dashboard/doctor");
  const a = await getAnalytics(user);
  const max = Math.max(1, ...a.days.map((d) => d.button + d.chat + d.staff));
  const share = (n: number) => (a.totals.all ? n / a.totals.all : 0);

  return (
    <>
      <h1>Analytics, last {DAYS} days</h1>
      <div className="stat-grid">
        <div className="panel stat"><span className="big-num">{a.totals.all}</span><span>bookings made</span></div>
        <div className="panel stat"><span className="big-num">{pct(a.cancelRate)}</span><span>of visits cancelled ({a.visitsInPeriod} visits)</span></div>
        <div className="panel stat"><span className="big-num">{a.callbacks.open}</span><span>call-backs waiting</span></div>
        <div className="panel stat">
          <span className="big-num">{a.chat.total ? pct(a.chat.router / a.chat.total) : "–"}</span>
          <span>of chat messages answered without the AI ({a.chat.router} of {a.chat.total})</span>
        </div>
      </div>

      <div className="cols" style={{ marginTop: 22 }}>
        <section className="panel col-main" aria-labelledby="per-day-h">
          <h2 id="per-day-h">Bookings made per day</h2>
          <div className="legend" aria-hidden="true">
            <span className="key k-button" /> Buttons <span className="key k-chat" /> Chat <span className="key k-staff" /> Reception
          </div>
          <div className="bars" role="img" aria-label={`Bookings made per day over the last ${DAYS} days`}>
            {a.days.map((d) => {
              const total = d.button + d.chat + d.staff;
              return (
                <div key={d.day} className="bar-col" title={`${formatDate(d.day)}: ${total} (buttons ${d.button}, chat ${d.chat}, reception ${d.staff})`}>
                  <div className="bar" style={{ height: `${(total / max) * 100}%` }}>
                    <span className="seg k-staff" style={{ flexGrow: d.staff }} />
                    <span className="seg k-chat" style={{ flexGrow: d.chat }} />
                    <span className="seg k-button" style={{ flexGrow: d.button }} />
                  </div>
                  <span className="bar-label">{Number(d.day.slice(8))}</span>
                </div>
              );
            })}
          </div>
          <table className="ledger sr-only">
            <caption>Bookings made per day</caption>
            <thead><tr><th>Day</th><th>Buttons</th><th>Chat</th><th>Reception</th></tr></thead>
            <tbody>{a.days.map((d) => <tr key={d.day}><td>{formatDate(d.day)}</td><td>{d.button}</td><td>{d.chat}</td><td>{d.staff}</td></tr>)}</tbody>
          </table>
          <h3>How people booked</h3>
          {(["button", "chat", "staff"] as const).map((k) => (
            <div key={k} className="hbar">
              <span>{{ button: "Buttons", chat: "Chat", staff: "Reception" }[k]}</span>
              <span className="hbar-track"><span className={`hbar-fill k-${k}`} style={{ width: pct(share(a.totals[k])) }} /></span>
              <span className="num">{a.totals[k]} ({pct(share(a.totals[k]))})</span>
            </div>
          ))}
        </section>

        <div className="col-side" style={{ display: "grid", gap: 22 }}>
          <section className="panel" aria-labelledby="next-h">
            <h2 id="next-h">Booked, next 7 days</h2>
            {a.upcoming.map((d) => (
              <div key={d.name} className="hbar">
                <span>{d.name}</span>
                <span className="hbar-track"><span className="hbar-fill k-button" style={{ width: `${(d.n / Math.max(1, ...a.upcoming.map((u) => u.n))) * 100}%` }} /></span>
                <span className="num">{d.n}</span>
              </div>
            ))}
          </section>
          <section className="panel" aria-labelledby="cb-cat-h">
            <h2 id="cb-cat-h">Call-backs by topic</h2>
            <p className="hint">Sorted automatically by the call-back model.</p>
            {a.callbacks.byCategory.length === 0 ? <p className="empty">No call-backs yet.</p> : (
              <ul className="plain-list">
                {a.callbacks.byCategory.map(([cat, n]) => (
                  <li key={cat}><span>{CALLBACK_LABELS[cat as CallbackCategory] ?? cat}</span><span className="num">{n}</span></li>
                ))}
              </ul>
            )}
          </section>
          <section className="panel" aria-labelledby="chat-h">
            <h2 id="chat-h">Chat messages</h2>
            {a.chat.total === 0 ? <p className="empty">No chat messages recorded yet.</p> : (
              <ul className="plain-list">
                <li><span>Answered by the intent router (no AI)</span><span className="num">{a.chat.router}</span></li>
                <li><span>Answered by the AI</span><span className="num">{a.chat.ai}</span></li>
                <li><span>Fixed replies (safety, confirmations)</span><span className="num">{a.chat.system}</span></li>
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
