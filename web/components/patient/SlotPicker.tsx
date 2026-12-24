"use client";
// Pick a day (ticket stubs), then a time. Only shows slots the server says are open.
import { useEffect, useState } from "react";
import { callApi, type SlotDTO } from "@/lib/client-api";
import { formatClock, formatDate, localMinutesOf, WEEKDAY_NAMES, weekdayOf } from "@/lib/time";

type Day = { date: string; openSlots: number };

function groupSlots(slots: SlotDTO[]) {
  const groups: { name: string; slots: SlotDTO[] }[] = [
    { name: "Morning", slots: [] },
    { name: "Afternoon", slots: [] },
    { name: "Evening", slots: [] },
  ];
  for (const s of slots) {
    const m = localMinutesOf(new Date(s.startsAt));
    groups[m < 12 * 60 ? 0 : m < 17 * 60 ? 1 : 2].slots.push(s);
  }
  return groups.filter((g) => g.slots.length > 0);
}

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
      <div role="group" aria-label="Available days" className="tickets">
        {days.map((d) => (
          <button
            key={d.date}
            type="button"
            className="ticket"
            aria-pressed={d.date === date}
            aria-label={`${formatDate(d.date)}, ${d.openSlots} open`}
            onClick={() => setDate(d.date)}
          >
            <span className="wd">{WEEKDAY_NAMES[weekdayOf(d.date)]}</span>
            <span className="big-num">{Number(d.date.slice(8))}</span>
            <small>{d.openSlots} open</small>
          </button>
        ))}
      </div>

      {!date && <p className="hint">Pick a day to see the times.</p>}
      {date && (
        <div role="group" aria-label="Available times">
          <h3>{formatDate(date).replace(/, \d{4}$/, "")}</h3>
          {!slots ? (
            <p className="loading">Loading times…</p>
          ) : slots.length === 0 ? (
            <p className="empty">That day just filled up. Please pick another day.</p>
          ) : (
            groupSlots(slots).map((g) => (
              <div key={g.name}>
                <h3 style={{ fontSize: "1rem", margin: "14px 0 8px" }}>{g.name}</h3>
                <div className="slot-grid">
                  {g.slots.map((s) => (
                    <button key={s.startsAt} type="button" className="slot" onClick={() => props.onPick(s)}>
                      {formatClock(new Date(s.startsAt))}
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
