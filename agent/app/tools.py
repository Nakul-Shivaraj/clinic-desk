"""Tools the AI can call. Read tools run straight away. Write tools
(book / reschedule / cancel) only PROPOSE an action: the patient must reply
"yes" before plain code carries it out (see graph.py)."""
import json
import re
from typing import Any

from pydantic import BaseModel, Field

from .clinic_api import ClinicApi, ClinicApiError
from .faq import FaqSearch
from datetime import date as _date

from .text_utils import local_hhmm, normalize_indian_mobile


def _weekday(iso_date: str) -> int:
    """0 = Sunday ... 6 = Saturday (same as the web app)"""
    return (_date.fromisoformat(iso_date).weekday() + 1) % 7

DATE = r"^\d{4}-\d{2}-\d{2}$"
TIME = r"^\d{2}:\d{2}$"


class get_clinic_info(BaseModel):
    """Clinic name, address, phone number and opening hours for each weekday."""


class list_doctors(BaseModel):
    """All doctors with id, specialty, consultation fee (INR) and weekly working hours."""


class find_open_slots(BaseModel):
    """Open appointment times for a doctor. Without a date: the days in the next 30 that
    have open times. With a date: the open start times (24h, clinic time) on that day.
    Only these times can be booked."""

    doctor_id: int
    date: str | None = Field(default=None, description="YYYY-MM-DD, clinic local date")


class book_appointment(BaseModel):
    """Propose a new booking. The system then emails the patient a 6-digit code, shows the
    details, and books ONLY when they reply with that code. Use exact values the patient gave."""

    doctor_id: int
    date: str = Field(description="YYYY-MM-DD")
    time: str = Field(description="HH:MM, 24h clinic time, must be an open slot")
    patient_name: str
    patient_phone: str = Field(description="Indian mobile number as the patient typed it")
    patient_email: str = Field(description="The patient's email; the booking code is sent there")


class reschedule_appointment(BaseModel):
    """Propose moving an existing booking to a new open time with the same doctor.
    Needs the booking code AND the phone number used to book. The patient must confirm."""

    booking_code: str
    phone: str
    new_date: str = Field(description="YYYY-MM-DD")
    new_time: str = Field(description="HH:MM, 24h clinic time")


class cancel_appointment(BaseModel):
    """Propose cancelling a booking. Needs the booking code AND the phone number used to
    book. The patient must confirm."""

    booking_code: str
    phone: str


class search_faq(BaseModel):
    """Search the clinic's FAQ answers for other questions about the clinic: parking, payment,
    insurance, what to bring, accessibility, languages, lab tests, walk-ins, or a doctor's
    background. Answer ONLY from the returned answers. Never use it for opening hours, fees or
    open times (use get_clinic_info, list_doctors and find_open_slots)."""

    question: str = Field(description="The patient's question, in their words")


class escalate_to_staff(BaseModel):
    """Ask clinic staff to call the patient back. Use for medical questions, complaints,
    anything you can't help with, or when the patient asks for a person."""

    patient_name: str
    patient_phone: str
    reason: str = Field(description="Short reason, in plain words")


TOOLS = [
    get_clinic_info, list_doctors, find_open_slots,
    book_appointment, reschedule_appointment, cancel_appointment, escalate_to_staff, search_faq,
]
WRITE_TOOLS = {"book_appointment", "reschedule_appointment", "cancel_appointment"}


_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]


def _clock(minutes: int) -> str:
    h, m = divmod(minutes, 60)
    return f"{(h % 12) or 12}:{m:02d} {'am' if h < 12 else 'pm'}"


def readable_week(rows: list[dict[str, Any]]) -> dict[str, str]:
    """[{weekday: 1, window: {start: 540, end: 780}}] -> {"Monday": "9:00 am - 1:00 pm", ..., "Sunday": "closed"}"""
    out = {}
    for wd in [1, 2, 3, 4, 5, 6, 0]:
        ws = sorted((r["window"] for r in rows if r["weekday"] == wd), key=lambda w: w["start"])
        out[_DAYS[wd]] = ", ".join(f"{_clock(w['start'])} - {_clock(w['end'])}" for w in ws) or "closed"
    return out


def _err(msg: str) -> dict[str, Any]:
    return {"ok": False, "error": msg}


async def _match_slot(api: ClinicApi, doctor_id: int, date: str, time: str) -> dict | str:
    """Returns the real slot from the API, or an error message. The AI can't invent one."""
    if not re.match(DATE, date or "") or not re.match(TIME, time or ""):
        return "Use date YYYY-MM-DD and time HH:MM."
    slots = await api.open_slots(doctor_id, date)
    for s in slots:
        if local_hhmm(s["startsAt"]) == time:
            return s
    open_times = [local_hhmm(s["startsAt"]) for s in slots]
    ask = "Tell the patient and let THEM choose. Do not book a different day or time they did not ask for."
    if not open_times:
        return f"No open times on {date} (doctor not working, on leave, or fully booked). {ask}"
    return f"{time} is not open on {date}. Open times that day: {', '.join(open_times)}. {ask}"


async def run_tool(
    name: str, args: dict[str, Any], api: ClinicApi, faq: FaqSearch | None = None
) -> tuple[dict[str, Any], dict | None]:
    """Returns (result for the AI, pending action or None)."""
    try:
        # Plain words for the AI (weekday names, "9:00 am"), not raw numbers it could misread.
        if name == "get_clinic_info":
            info = await api.clinic_info()
            return {
                "ok": True, "name": info["name"], "address": info["address"], "phone": info["phone"],
                "opening_hours": readable_week(info["hours"]),
            }, None

        if name == "list_doctors":
            info = await api.clinic_info()
            doctors = [
                {"doctor_id": d["id"], "name": d["name"], "specialty": d["specialty"], "fee_inr": d["feeInr"],
                 "slot_minutes": d["slotMinutes"], "working_hours": readable_week(d["hours"])}
                for d in info["doctors"]
            ]
            return {"ok": True, "doctors": doctors}, None

        if name == "find_open_slots":
            a = find_open_slots(**args)
            if a.date:
                if not re.match(DATE, a.date):
                    return _err("Use date YYYY-MM-DD."), None
                slots = await api.open_slots(a.doctor_id, a.date)
                return {"ok": True, "date": a.date, "day": _DAYS[_weekday(a.date)],
                        "open_times": [local_hhmm(s["startsAt"]) for s in slots]}, None
            days = await api.open_days(a.doctor_id)
            return {"ok": True, "open_days": [
                {"date": d["date"], "day": _DAYS[_weekday(d["date"])], "open_slots": d["openSlots"]} for d in days
            ]}, None

        if name == "book_appointment":
            a = book_appointment(**args)
            phone = normalize_indian_mobile(a.patient_phone)
            if not phone:
                return _err("Phone must be a 10-digit Indian mobile number. Ask the patient again."), None
            name_clean = " ".join(a.patient_name.split())
            if len(name_clean) < 2:
                return _err("Ask the patient for their name."), None
            slot = await _match_slot(api, a.doctor_id, a.date, a.time)
            if isinstance(slot, str):
                return _err(slot), None
            doctor = next((d for d in (await api.clinic_info())["doctors"] if d["id"] == a.doctor_id), None)
            if not doctor:
                return _err("Unknown doctor_id. Call list_doctors."), None
            email = a.patient_email.strip().lower()
            if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[a-z]{2,}", email):
                return _err("Ask the patient for a valid email address. The booking code is emailed there."), None
            sent = await api.start_verification(email)  # emails a 6-digit code to prove it's theirs
            pending = {
                "type": "book", "doctor_id": a.doctor_id, "doctor_name": doctor["name"],
                "specialty": doctor["specialty"], "fee": doctor["feeInr"],
                "starts_at": slot["startsAt"], "patient_name": name_clean, "patient_phone": phone,
                "patient_email": email, "dev_code": sent.get("devCode"),
            }
            return {"ok": True, "status": "Waiting for the patient to confirm."}, pending

        if name in ("reschedule_appointment", "cancel_appointment"):
            a = (reschedule_appointment if name == "reschedule_appointment" else cancel_appointment)(**args)
            booking = await api.find_booking(a.booking_code, a.phone)  # needs code AND phone
            if booking["status"] != "booked":
                return _err("That booking is already cancelled."), None
            phone = normalize_indian_mobile(a.phone)
            base = {
                "code": booking["bookingCode"], "phone": phone, "doctor_name": booking["doctorName"],
                "starts_at": booking["startsAt"],
            }
            if name == "cancel_appointment":
                return {"ok": True, "status": "Waiting for the patient to confirm."}, {"type": "cancel", **base}
            slot = await _match_slot(api, booking["doctorId"], a.new_date, a.new_time)
            if isinstance(slot, str):
                return _err(slot), None
            pending = {"type": "reschedule", **base, "new_starts_at": slot["startsAt"]}
            return {"ok": True, "status": "Waiting for the patient to confirm."}, pending

        if name == "search_faq":
            a = search_faq(**args)
            if faq is None:
                return _err("FAQ search is not available. Offer a staff call-back."), None
            hits = await faq.search(a.question)
            if not hits:
                return {"ok": True, "matches": [], "note": "No FAQ answers this. Say you don't have that information and offer a staff call-back. Do not guess."}, None
            return {"ok": True, "matches": [h.as_dict() for h in hits],
                    "note": "Answer only with facts from these answers. If none of them really answers the question, say you don't know and offer a call-back."}, None

        if name == "escalate_to_staff":
            a = escalate_to_staff(**args)
            if not normalize_indian_mobile(a.patient_phone):
                return _err("Phone must be a 10-digit Indian mobile number. Ask the patient again."), None
            await api.create_callback(a.patient_name, a.patient_phone, a.reason)
            return {"ok": True, "status": "Call-back request sent to clinic staff."}, None

        return _err(f"Unknown tool {name}."), None
    except ClinicApiError as e:
        return _err(e.message), None
    except (TypeError, ValueError) as e:
        return _err(f"Bad arguments: {e}"), None


def as_text(result: dict[str, Any]) -> str:
    return json.dumps(result, ensure_ascii=False)
