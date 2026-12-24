"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { callApi } from "@/lib/client-api";

type Msg = { from: "you" | "clinic"; text: string; kind?: string };
type Reply = { reply: string; kind: string; quick_replies: string[] };
type Status = "checking" | "ready" | "waking";

const GREETING: Msg = {
  from: "clinic",
  text: "Hi! I can book, change or cancel appointments, and answer questions about our hours, doctors and fees. I can’t give medical advice.",
};
const STORE = "clinic-chat-v1";

function load(): { threadId: string; messages: Msg[]; quick: string[] } {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORE) ?? "null");
    if (saved?.threadId) return saved;
  } catch {}
  return { threadId: crypto.randomUUID(), messages: [GREETING], quick: [] };
}

export function ChatBox() {
  const [threadId, setThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Msg[]>([GREETING]);
  const [quick, setQuick] = useState<string[]>([]);
  const [status, setStatus] = useState<Status>("checking");
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  // Restore this tab's chat (survives a page refresh)
  useEffect(() => {
    const s = load();
    setThreadId(s.threadId);
    setMessages(s.messages);
    setQuick(s.quick);
  }, []);

  useEffect(() => {
    if (!threadId) return;
    try {
      sessionStorage.setItem(STORE, JSON.stringify({ threadId, messages, quick }));
    } catch {}
    endRef.current?.scrollIntoView({ block: "end" });
  }, [threadId, messages, quick]);

  // Is the AI service awake? Free hosting sleeps when idle; pinging wakes it.
  useEffect(() => {
    if (status === "ready") return;
    let stopped = false;
    let tries = 0;
    async function check() {
      const r = await callApi<{ ready: boolean }>("/api/chat/health");
      if (stopped) return;
      if (r.ok && r.data.ready) return setStatus("ready");
      setStatus("waking");
      if (++tries < 36) timer = setTimeout(check, 5000); // keep trying for ~3 minutes
    }
    let timer = setTimeout(check, 0);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [status]);

  async function send(text: string) {
    const clean = text.trim();
    if (!clean || !threadId || busy) return;
    setError(null);
    setBusy(true);
    setQuick([]);
    setMessages((m) => [...m, { from: "you", text: clean }]);
    setInput("");
    const r = await callApi<Reply>("/api/chat", { threadId, message: clean });
    setBusy(false);
    if (r.ok) {
      setMessages((m) => [...m, { from: "clinic", text: r.data.reply, kind: r.data.kind }]);
      setQuick(r.data.quick_replies ?? []);
      return;
    }
    // Not answered: put the message back in the box so they can send it again
    setMessages((m) => m.slice(0, -1));
    setInput(clean);
    if (r.code === "agent_offline") setStatus("waking"); // AI service asleep: show the banner
    else setError(r.error); // slow or failed: say so, keep chatting
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    send(input);
  }

  function newChat() {
    setThreadId(crypto.randomUUID());
    setMessages([GREETING]);
    setQuick([]);
    setError(null);
  }

  return (
    <div className="chat">
      {status === "waking" && (
        <div className="waking" role="status">
          <p>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
            <span><strong>Chat is waking up, buttons work now.</strong> It can take about a minute on our free server.</span>
          </p>
          <div className="form-actions">
            <Link href="/book" className="btn">Book with buttons</Link>
            <Link href="/manage" className="btn quiet">Change or cancel</Link>
          </div>
        </div>
      )}

      <div className="chat-log" role="log" aria-live="polite" aria-label="Conversation">
        {messages.map((m, i) => (
          <div key={i} className={`bubble ${m.from === "you" ? "from-you" : "from-clinic"} ${m.kind === "safety" ? "safety" : ""}`}>
            <span className="sr-only">{m.from === "you" ? "You:" : "Clinic:"}</span>
            {m.text}
          </div>
        ))}
        {busy && <div className="bubble from-clinic typing">Typing…</div>}
        <div ref={endRef} />
      </div>

      {quick.length > 0 && !busy && (
        <div className="quick" role="group" aria-label="Quick replies">
          {quick.map((q) => (
            <button key={q} type="button" className={q === "Yes" ? undefined : "quiet"} onClick={() => send(q)}>
              {q}
            </button>
          ))}
        </div>
      )}

      {error && <p className="msg-error" role="alert">{error}</p>}

      <form className="chat-form" onSubmit={onSubmit}>
        <label className="sr-only" htmlFor="chat-input">Your message</label>
        <input
          id="chat-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={600}
          autoComplete="off"
          placeholder={status === "ready" ? "Type your message" : "Chat is waking up…"}
          disabled={status !== "ready"}
        />
        <button type="submit" disabled={status !== "ready" || busy || !input.trim()}>Send</button>
      </form>
      <button type="button" className="quiet new-chat" onClick={newChat}>Start a new chat</button>
    </div>
  );
}
