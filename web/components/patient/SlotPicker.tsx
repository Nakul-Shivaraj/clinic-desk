"use client";
// Pick a day, then a time. Only shows slots the server says are open.
import { useEffect, useState } from "react";
import { callApi, type SlotDTO } from "@/lib/client-api";
import { formatClock, formatDate } from "@/lib/time";

type Day = { date: string; openSlots: number };

export function SlotPicker(props: {
  doctorId: number;
  onPick: (slot: SlotDTO) => void;
  notice?: string | null; // e.g. "that time was just taken"
}) {
  const [days, setDays] = useState<Day[] | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [slots, setSlots] = useState<SlotDTO[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    callApi<Day[]>(`/api/slots/days?doctorId=${props.doctorId}`).then((r) => {
      if (!alive) return;
      if (r.ok) setDays(r.data);
      else setError(r.error);
    });
    return () => {
      alive = false;
    };
  }, [props.doctorId]);

  useEffect(() => {
    if (!date) return;
    let alive = true;
    setSlots(null);
    callApi<SlotDTO[]>(`/api/slots?doctorId=${props.doctorId}&date=${date}`).then((r) => {
      if (!alive) return;
      if (r.ok) setSlots(r.data);
      else setError(r.error);
    });
    return () => {
      alive = false;
    };
  }, [date, props.doctorId]);

  if (error) return <p className="msg-error" role="alert">{error}</p>;
  if (!days) return <p className="loading">Finding open days…</p>;
  if (days.length === 0)
    return <p className="empty">No open times in the next 30 days. Please choose another doctor or ask for a call-back.</p>;

  return (
    <div className="slot-picker">
      {props.notice && <p className="msg-error" role="alert">{props.notice}</p>}
      <div role="group" aria-label="Available days" className="chip-row">
        {days.map((d) => (
          <button
            key={d.date}
            type="button"
            className={d.date === date ? "chip chip-on" : "chip"}
            aria-pressed={d.date === date}
            onClick={() => setDate(d.date)}
          >
            {formatDate(d.date).replace(/, \d{4}$/, "")}
            <small>{d.openSlots} open</small>
          </button>
        ))}
      </div>

      {date && (
        <>
          <h3>Times on {formatDate(date)}</h3>
          {!slots ? (
            <p className="loading">Loading times…</p>
          ) : slots.length === 0 ? (
            <p className="empty">That day just filled up. Please pick another day.</p>
          ) : (
            <div role="group" aria-label="Available times" className="slot-grid">
              {slots.map((s) => (
                <button key={s.startsAt} type="button" className="slot" onClick={() => props.onPick(s)}>
                  {formatClock(new Date(s.startsAt))}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
