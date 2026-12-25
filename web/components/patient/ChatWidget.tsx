"use client";
// Chat button on every patient page. Opens a small chat window (full screen on phones).
// Same conversation as the Chat page, so patients can move between them.
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

// The chat (and voice) code only downloads when someone opens the chat window,
// so every other page stays light.
const ChatBox = dynamic(() => import("@/app/(patient)/chat/ChatBox").then((m) => m.ChatBox), {
  ssr: false,
  loading: () => <p className="loading" style={{ padding: 16 }}>Opening chat…</p>,
});

export function ChatWidget() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const fab = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);

  // Start waking the free AI server in the background, so the chat is ready sooner.
  useEffect(() => {
    fetch("/api/chat/health").catch(() => {});
  }, []);

  useEffect(() => {
    if (!open) return;
    const focus = setTimeout(() => panel.current?.querySelector<HTMLInputElement>("input")?.focus(), 300);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(focus);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function close() {
    setOpen(false);
    fab.current?.focus();
  }

  if (path === "/chat") return null; // the full chat page is already open

  return (
    <>
      {open && (
        <section ref={panel} className="chat-pop" role="dialog" aria-label="Chat with the clinic">
          <header className="chat-pop-head">
            <strong>Chat with us</strong>
            <button type="button" className="chat-pop-close" onClick={close} aria-label="Close chat">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </header>
          <ChatBox variant="widget" />
        </section>
      )}
      <button ref={fab} type="button" className="chat-fab" aria-expanded={open} onClick={() => (open ? close() : setOpen(true))}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 5h16v11H9l-5 4z" />}
        </svg>
        <span>{open ? "Close" : "Chat"}</span>
      </button>
    </>
  );
}
