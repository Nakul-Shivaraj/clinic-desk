"use client";
// First-time guided tour of the booking steps: dims the page, highlights the part to use
// next, and explains it in one line. Shown once (remembered on the device); "Show me how"
// replays it. It never blocks clicks: the highlight is only a picture.
import { useCallback, useEffect, useLayoutEffect, useState } from "react";

export const TOUR_KEY = "clinic-tour-booking";

type Step = "doctor" | "time" | "details" | "check";
const TIPS: Record<Step, { target: string; text: string }> = {
  doctor: { target: ".choice-list", text: "Pick the doctor you want to see. The fee and working days are under each name." },
  time: { target: ".tickets", text: "Pick a day (the small number is how many times are free), then tap a time below." },
  details: { target: ".flow form", text: "Enter the patient’s name, mobile number and email. We’ll email a 6-digit code." },
  check: { target: "input[autocomplete='one-time-code']", text: "Check the details, type the code from your email, then press Confirm booking." },
};
const ORDER: Step[] = ["doctor", "time", "details", "check"];

export function useTour() {
  const [active, setActive] = useState(false);
  useEffect(() => {
    try {
      setActive(localStorage.getItem(TOUR_KEY) !== "done");
    } catch {}
  }, []);
  const finish = useCallback(() => {
    setActive(false);
    try {
      localStorage.setItem(TOUR_KEY, "done");
    } catch {}
  }, []);
  const replay = useCallback(() => {
    try {
      localStorage.removeItem(TOUR_KEY);
    } catch {}
    setActive(true);
  }, []);
  return { active, finish, replay };
}

export function BookingTour({ step, onFinish }: { step: string; onFinish: () => void }) {
  const [seen, setSeen] = useState<string[]>([]);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const tip = ORDER.includes(step as Step) && !seen.includes(step) ? TIPS[step as Step] : null;

  const measure = useCallback(() => {
    const el = tip && document.querySelector(tip.target);
    setRect(el ? el.getBoundingClientRect() : null);
  }, [tip]);

  useLayoutEffect(() => {
    if (!tip) return;
    const el = document.querySelector(tip.target);
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
    const t = setTimeout(measure, 350); // after the scroll
    measure();
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      clearTimeout(t);
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [tip, measure]);

  if (!tip || !rect) return null;
  const n = ORDER.indexOf(step as Step) + 1;
  const pad = 8;
  const below = rect.bottom + 180 < window.innerHeight;
  const gotIt = () => (n === ORDER.length ? onFinish() : setSeen((s) => [...s, step]));

  return (
    <>
      <div
        className="tour-spot"
        aria-hidden="true"
        style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }}
      />
      <div
        className="tour-tip"
        role="dialog"
        aria-label={`Booking tip ${n} of ${ORDER.length}`}
        style={{
          left: Math.max(12, Math.min(rect.left, window.innerWidth - 332)),
          ...(below ? { top: rect.bottom + pad + 10 } : { bottom: window.innerHeight - rect.top + pad + 10 }),
        }}
      >
        <span className="tour-count">Tip {n} of {ORDER.length}</span>
        <p role="status">{tip.text}</p>
        <div className="tour-actions">
          <button type="button" onClick={gotIt}>{n === ORDER.length ? "Done" : "Got it"}</button>
          {n < ORDER.length && <button type="button" className="plain" onClick={onFinish}>Skip tips</button>}
        </div>
      </div>
    </>
  );
}
