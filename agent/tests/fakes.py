"""Test doubles: a scripted 'AI' and an in-memory clinic API. No real Gemini calls."""
import itertools
from datetime import datetime, timedelta, timezone
from typing import Any, Callable

from langchain_core.messages import AIMessage

from app.clinic_api import ClinicApiError
from app.text_utils import IST

NOW = datetime(2030, 1, 7, 8, 0, tzinfo=IST)  # Monday 08:00 clinic time
CODE = "246810"  # the "emailed" code the fake clinic accepts
MON = "2030-01-07"


def call(name: str, **args: Any) -> AIMessage:
    """An AI reply that calls one tool."""
    call.n = getattr(call, "n", 0) + 1
    return AIMessage("", tool_calls=[{"name": name, "args": args, "id": f"call_{call.n}"}])


class FakeLLM:
    """Returns scripted replies in order. A script item can be an AIMessage, a str,
    an Exception (raised), or a function of the message list."""

    def __init__(self, script: list[Any] | None = None):
        self.script = list(script or [])
        self.calls = 0
        self.seen: list[list[Any]] = []

    def bind_tools(self, tools: Any) -> "FakeLLM":
        return self

    async def ainvoke(self, messages: list[Any]) -> AIMessage:
        self.calls += 1
        self.seen.append(messages)
        if not self.script:
            raise AssertionError("The AI was called but nothing was scripted")
        item = self.script.pop(0)
        if isinstance(item, Exception):
            raise item
        if callable(item):
            item = item(messages)
        return AIMessage(item) if isinstance(item, str) else item


def utc_iso(date: str, hhmm: str) -> str:
    y, m, d = map(int, date.split("-"))
    h, mi = map(int, hhmm.split(":"))
    t = datetime(y, m, d, h, mi, tzinfo=IST).astimezone(timezone.utc)
    return t.isoformat().replace("+00:00", "Z")


class FakeClinicApi:
    def __init__(self):
        self.doctors = [
            {"id": 1, "name": "Dr. Anita Rao", "specialty": "General Physician", "feeInr": 400, "slotMinutes": 15, "hours": []},
            {"id": 2, "name": "Dr. Vikram Shetty", "specialty": "Pediatrician", "feeInr": 500, "slotMinutes": 20, "hours": []},
        ]
        self.open = {(1, MON): ["09:00", "09:15", "09:30", "10:00"]}
        self.bookings: dict[str, dict[str, Any]] = {}
        self.callbacks: list[dict[str, Any]] = []
        self.write_calls: list[str] = []
        self._codes = (f"ABC{n:03d}".replace("0", "2").replace("1", "3") for n in itertools.count(100))

    async def clinic_info(self):
        return {"name": "Sunrise Family Clinic", "address": "Jayanagar", "phone": "080", "timezone": "Asia/Kolkata",
                "hours": [], "doctors": [dict(d) for d in self.doctors]}

    async def open_days(self, doctor_id):
        return [{"date": d, "openSlots": len(t)} for (doc, d), t in self.open.items() if doc == doctor_id and t]

    async def open_slots(self, doctor_id, date):
        return [{"startsAt": utc_iso(date, t), "endsAt": utc_iso(date, t)} for t in self.open.get((doctor_id, date), [])]

    def _view(self, b):
        d = next(x for x in self.doctors if x["id"] == b["doctorId"])
        return {**b, "doctorName": d["name"], "specialty": d["specialty"], "feeInr": d["feeInr"]}

    async def find_booking(self, code, phone):
        b = self.bookings.get(code.upper().replace("-", ""))
        if not b or b["phone"] != phone.replace(" ", "")[-10:]:
            raise ClinicApiError(404, "No booking found with that code and phone number.")
        return self._view(b)

    def _take(self, doctor_id, starts_at):
        for (doc, date), times in self.open.items():
            for t in times:
                if doc == doctor_id and utc_iso(date, t) == starts_at:
                    times.remove(t)
                    return
        raise ClinicApiError(409, "Sorry, that time was just taken.", "slot_unavailable")

    async def start_verification(self, email):
        self.codes_sent = getattr(self, "codes_sent", []) + [email]
        return {"sent": True}

    async def book(self, doctor_id, starts_at, name, phone, email, code):
        if code != CODE:
            raise ClinicApiError(400, "That code is wrong or has expired.", "bad_code")
        self.write_calls.append("book")
        self._take(doctor_id, starts_at)
        code = next(self._codes)
        self.bookings[code] = {"bookingCode": code, "doctorId": doctor_id, "startsAt": starts_at, "endsAt": starts_at,
                               "status": "booked", "patientName": name, "phone": phone}
        return self._view(self.bookings[code])

    async def reschedule(self, code, phone, new_starts_at):
        self.write_calls.append("reschedule")
        b = self.bookings[code]
        self._take(b["doctorId"], new_starts_at)
        b["startsAt"] = new_starts_at
        return self._view(b)

    async def cancel(self, code, phone):
        self.write_calls.append("cancel")
        self.bookings[code]["status"] = "cancelled"
        return self._view(self.bookings[code])

    async def create_callback(self, name, phone, reason):
        self.callbacks.append({"name": name, "phone": phone, "reason": reason})
        return {"ok": True}


class FakeEmbedder:
    """Word-overlap 'embeddings' (768 numbers), so FAQ tests need no Gemini quota."""

    STOP = {"the", "a", "an", "is", "are", "do", "you", "i", "my", "to", "can", "of", "there", "what", "how",
            "at", "in", "for", "and", "or", "me", "with", "question", "answer", "it", "your", "we", "our"}

    def __init__(self):
        self.calls = 0

    def _vec(self, text: str) -> list[float]:
        import re
        import zlib
        v = [0.0] * 768
        for w in re.findall(r"[a-z]+", text.lower()):
            if w in self.STOP:
                continue
            w = re.sub(r"(ing|s)$", "", w)
            v[zlib.crc32(w.encode()) % 768] += 1.0
        return v

    async def embed_documents(self, texts):
        self.calls += 1
        return [self._vec(t) for t in texts]

    async def embed_query(self, text):
        self.calls += 1
        return self._vec(text)
