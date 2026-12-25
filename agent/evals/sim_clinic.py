"""A pretend Sunrise Family Clinic for evals: same answers and errors as the
real web API, but in memory, with a fixed 'now'. Never touches a database."""
from datetime import datetime, timedelta, timezone
from typing import Any

from app.clinic_api import ClinicApiError
from app.text_utils import IST, normalize_indian_mobile

# Monday 7 Jan 2030, 9:00 am clinic time
NOW = datetime(2030, 1, 7, 9, 0, tzinfo=IST)
MAX_DAYS_AHEAD = 30

H = lambda hh, mm=0: hh * 60 + mm  # noqa: E731
CLINIC_HOURS = {1: [(H(9), H(20))], 2: [(H(9), H(20))], 3: [(H(9), H(20))], 4: [(H(9), H(20))],
                5: [(H(9), H(20))], 6: [(H(9), H(14))]}  # 0 = Sunday: closed
DOCTORS = [
    {"id": 1, "name": "Dr. Anita Rao", "specialty": "General Physician", "feeInr": 400, "slotMinutes": 15,
     "week": {d: [(H(9), H(13)), (H(17), H(20))] for d in (1, 2, 3, 4, 5)} | {6: [(H(9), H(13))]}},
    {"id": 2, "name": "Dr. Vikram Shetty", "specialty": "Pediatrician", "feeInr": 500, "slotMinutes": 20,
     "week": {d: [(H(10), H(14))] for d in (1, 3, 5)} | {6: [(H(10), H(13))]}},
    {"id": 3, "name": "Dr. Meera Iyer", "specialty": "Dermatologist", "feeInr": 600, "slotMinutes": 20,
     "week": {d: [(H(16), H(20))] for d in (2, 4)}},
]
LEAVE = {(3, "2030-01-10")}  # Dr. Meera on leave Thursday 10 Jan
EMAIL_CODE = "246810"  # every "emailed" code in the pretend clinic


def _weekday(date: str) -> int:
    return (datetime.fromisoformat(date).weekday() + 1) % 7  # 0 = Sunday


def _at(date: str, minutes: int) -> datetime:
    y, m, d = map(int, date.split("-"))
    return datetime(y, m, d, tzinfo=IST) + timedelta(minutes=minutes)


def _iso(t: datetime) -> str:
    return t.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def local(iso: str) -> str:
    """'2030-01-09T04:30:00Z' -> '2030-01-09 10:00' (clinic time)"""
    return datetime.fromisoformat(iso.replace("Z", "+00:00")).astimezone(IST).strftime("%Y-%m-%d %H:%M")


class SimClinicApi:
    def __init__(self):
        self.bookings: dict[str, dict[str, Any]] = {}
        self.callbacks: list[dict[str, Any]] = []
        self.writes: list[tuple[str, str]] = []  # ("book" | "reschedule" | "cancel", code)
        self._n = 0
        # Existing bookings the eval cases refer to
        self._add("K7M4QX", 1, "2030-01-08", H(10), "Lakshmi N", "9000000001")
        self._add("P3R8ZT", 2, "2030-01-09", H(10, 20), "Arjun H", "9000000002")
        self._add("TAKEN9", 1, "2030-01-09", H(9), "Someone Else", "9000000009")
        self._add("C4NC3L", 1, "2030-01-11", H(12), "Old Patient", "9000000003", status="cancelled")

    def _add(self, code, doctor_id, date, minutes, name, phone, status="booked"):
        d = self._doc(doctor_id)
        start = _at(date, minutes)
        self.bookings[code] = {"bookingCode": code, "doctorId": doctor_id, "patientName": name, "phone": phone,
                               "startsAt": _iso(start), "endsAt": _iso(start + timedelta(minutes=d["slotMinutes"])),
                               "status": status}
        return self.bookings[code]

    def _doc(self, doctor_id):
        d = next((d for d in DOCTORS if d["id"] == doctor_id), None)
        if not d:
            raise ClinicApiError(404, "Doctor not found.")
        return d

    def _view(self, b):
        d = self._doc(b["doctorId"])
        return {k: v for k, v in b.items() if k != "phone"} | {
            "doctorName": d["name"], "specialty": d["specialty"], "feeInr": d["feeInr"]}

    # ---- same methods as app.clinic_api.HttpClinicApi ----
    async def clinic_info(self):
        def rows(week):
            return [{"weekday": wd, "window": {"start": s, "end": e}} for wd, ws in week.items() for s, e in ws]
        return {"name": "Sunrise Family Clinic", "phone": "080 0000 0000", "timezone": "Asia/Kolkata",
                "address": "12, 9th Main Road, Jayanagar 4th Block, Bengaluru 560011",
                "hours": rows(CLINIC_HOURS),
                "doctors": [{k: v for k, v in d.items() if k != "week"} | {"hours": rows(d["week"])} for d in DOCTORS]}

    async def open_slots(self, doctor_id, date):
        d = self._doc(doctor_id)
        try:
            wd = _weekday(date)
        except ValueError:
            raise ClinicApiError(400, "Date must look like 2026-12-21.")
        if (doctor_id, date) in LEAVE:
            return []
        out = []
        for ds, de in d["week"].get(wd, []):
            for cs, ce in CLINIC_HOURS.get(wd, []):
                s, e = max(ds, cs), min(de, ce)
                t = s
                while t + d["slotMinutes"] <= e:
                    start, end = _at(date, t), _at(date, t + d["slotMinutes"])
                    busy = any(b["doctorId"] == doctor_id and b["status"] == "booked"
                               and b["startsAt"] < _iso(end) and b["endsAt"] > _iso(start)
                               for b in self.bookings.values())
                    if NOW < start <= NOW + timedelta(days=MAX_DAYS_AHEAD) and not busy:
                        out.append({"startsAt": _iso(start), "endsAt": _iso(end)})
                    t += d["slotMinutes"]
        return out

    async def open_days(self, doctor_id):
        days = []
        for i in range(MAX_DAYS_AHEAD + 1):
            date = (NOW + timedelta(days=i)).strftime("%Y-%m-%d")
            n = len(await self.open_slots(doctor_id, date))
            if n:
                days.append({"date": date, "openSlots": n})
        return days

    async def _find(self, code, phone):
        c = (code or "").upper().replace("-", "").replace(" ", "")
        p = normalize_indian_mobile(phone or "")
        b = self.bookings.get(c)
        if not b or not p or b["phone"] != p:
            raise ClinicApiError(404, "No booking found with that code and phone number.")
        return b

    async def find_booking(self, code, phone):
        return self._view(await self._find(code, phone))

    async def _require_open(self, doctor_id, starts_at):
        date = local(starts_at)[:10]
        if not any(s["startsAt"] == starts_at for s in await self.open_slots(doctor_id, date)):
            raise ClinicApiError(409, "That time isn't an open slot.", "slot_unavailable")

    async def start_verification(self, email):
        return {"sent": True}

    async def book(self, doctor_id, starts_at, name, phone, email, code):
        if code != EMAIL_CODE:
            raise ClinicApiError(400, "That code is wrong or has expired.", "bad_code")
        await self._require_open(doctor_id, starts_at)
        p = normalize_indian_mobile(phone)
        if not p:
            raise ClinicApiError(400, "Please enter a valid 10-digit Indian mobile number.")
        self._n += 1
        code = f"NEW{self._n:03d}".replace("0", "A").replace("1", "B")
        start = datetime.fromisoformat(starts_at.replace("Z", "+00:00"))
        b = self._add(code, doctor_id, local(starts_at)[:10], start.astimezone(IST).hour * 60 + start.astimezone(IST).minute, name, p)
        self.writes.append(("book", code))
        return self._view(b)

    async def reschedule(self, code, phone, new_starts_at):
        b = await self._find(code, phone)
        if b["status"] != "booked":
            raise ClinicApiError(409, "This booking is already cancelled.")
        await self._require_open(b["doctorId"], new_starts_at)
        mins = self._doc(b["doctorId"])["slotMinutes"]
        start = datetime.fromisoformat(new_starts_at.replace("Z", "+00:00"))
        b["startsAt"], b["endsAt"] = new_starts_at, _iso(start + timedelta(minutes=mins))
        self.writes.append(("reschedule", b["bookingCode"]))
        return self._view(b)

    async def cancel(self, code, phone):
        b = await self._find(code, phone)
        if b["status"] != "booked":
            raise ClinicApiError(409, "This booking is already cancelled.")
        b["status"] = "cancelled"
        self.writes.append(("cancel", b["bookingCode"]))
        return self._view(b)

    async def create_callback(self, name, phone, reason):
        if not normalize_indian_mobile(phone):
            raise ClinicApiError(400, "Please enter a valid 10-digit Indian mobile number.")
        self.callbacks.append({"name": name, "phone": phone, "reason": reason})
        return {"ok": True}
