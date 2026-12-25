"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { callApi } from "@/lib/client-api";
import { canSpeak, makeRecognition, speak, stopSpeaking } from "@/lib/voice";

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

export function ChatBox({ variant = "page" }: { variant?: "page" | "widget" }) {
  const [threadId, setThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Msg[]>([GREETING]);
  const [quick, setQuick] = useState<string[]>([]);
  const [status, setStatus] = useState<Status>("checking");
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Voice: speak into the mic, and hear replies read aloud (browser features, no server).
  const [micSupported, setMicSupported] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [readAloud, setReadAloud] = useState(false);
  const recognition = useRef<ReturnType<typeof makeRecognition>>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [fromVoice, setFromVoice] = useState(false); // the text in the box came from the mic

  useEffect(() => {
    setMicSupported(makeRecognition() !== null);
    setSpeechSupported(canSpeak());
    try {
      setReadAloud(localStorage.getItem("clinic-read-aloud") === "on");
    } catch {}
    return () => stopSpeaking();
  }, []);

  function toggleReadAloud() {
    const next = !readAloud;
    setReadAloud(next);
    if (!next) stopSpeaking();
    try {
      localStorage.setItem("clinic-read-aloud", next ? "on" : "off");
    } catch {}
  }

  function toggleMic() {
    if (listening) {
      recognition.current?.stop();
      return;
    }
    const r = makeRecognition();
    if (!r) return;
    recognition.current = r;
    stopSpeaking();
    setFromVoice(false);
    setError(null);
    r.onresult = (e) => {
      const result = e.results[e.results.length - 1];
      const text = result[0].transcript;
      setInput(text);
      if (result.isFinal) {
        // Don't send yet: let the patient check (and fix) what was heard, then press Send.
        setFromVoice(true);
        setTimeout(() => inputRef.current?.focus(), 0);
      }
    };
    r.onerror = (e) => {
      setError(e.error === "not-allowed" ? "Please allow the microphone to talk to the chat." : "Sorry, I couldn’t hear that. Please try again or type.");
    };
    r.onend = () => setListening(false);
    setListening(true);
    r.start();
  }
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

  async function send(text: string, spoken = fromVoice) {
    const clean = text.trim();
    if (!clean || !threadId || busy) return;
    stopSpeaking();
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
      if (spoken || readAloud) speak(r.data.reply);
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
    <div className={variant === "widget" ? "chat chat-widget-body" : "chat"}>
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
        <label className="sr-only" htmlFor={variant === "widget" ? "chat-input-widget" : "chat-input"}>Your message</label>
        <input
          id={variant === "widget" ? "chat-input-widget" : "chat-input"}
          ref={inputRef}
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            if (!e.target.value) setFromVoice(false);
          }}
          maxLength={600}
          autoComplete="off"
          placeholder={status === "ready" ? "Type your message" : "Chat is waking up…"}
          disabled={status !== "ready"}
        />
        {micSupported && (
          <button
            type="button"
            className={listening ? "mic listening" : "mic"}
            onClick={toggleMic}
            disabled={status !== "ready" || busy}
            aria-pressed={listening}
            aria-label={listening ? "Stop listening" : "Talk instead of typing"}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
            </svg>
          </button>
        )}
        <button type="submit" disabled={status !== "ready" || busy || !input.trim()}>Send</button>
      </form>
      {listening && <p className="hint" role="status" style={{ margin: 0 }}>Listening… speak now (Indian English).</p>}
      {fromVoice && !listening && input && (
        <p className="hint" role="status" style={{ margin: 0 }}>Check what we heard. Fix any words, then press Send.</p>
      )}
      <div className="form-actions" style={{ marginTop: 0 }}>
        <button type="button" className="quiet new-chat" onClick={newChat}>Start a new chat</button>
        {speechSupported && (
          <button type="button" className="quiet" onClick={toggleReadAloud} aria-pressed={readAloud}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 9v6h4l5 4V5L8 9H4z" />{readAloud && <path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" />}
            </svg>
            Read replies aloud
          </button>
        )}
      </div>
      {micSupported && variant === "page" && (
        <p className="hint" style={{ margin: 0 }}>Voice uses your browser’s speech service, so avoid saying anything private.</p>
      )}
    </div>
  );
}
