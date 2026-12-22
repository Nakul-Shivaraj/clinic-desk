"""Tools the AI can call. Read tools run straight away. Write tools
(book / reschedule / cancel) only PROPOSE an action: the patient must reply
"yes" before plain code carries it out (see graph.py)."""
import json
import re
from typing import Any

from pydantic import BaseModel, Field

from .clinic_api import ClinicApi, ClinicApiError
from .text_utils import local_hhmm, normalize_indian_mobile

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
    """Propose a new booking. The system then shows the details to the patient and books
    ONLY if they reply yes. Use exact values the patient gave."""

    doctor_id: int
    date: str = Field(description="YYYY-MM-DD")
    time: str = Field(description="HH:MM, 24h clinic time, must be an open slot")
    patient_name: str
    patient_phone: str = Field(description="Indian mobile number as the patient typed it")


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


class escalate_to_staff(BaseModel):
    """Ask clinic staff to call the patient back. Use for medical questions, complaints,
    anything you can't help with, or when the patient asks for a person."""

    patient_name: str
    patient_phone: str
    reason: str = Field(description="Short reason, in plain words")


TOOLS = [
    get_clinic_info, list_doctors, find_open_slots,
    book_appointment, reschedule_appointment, cancel_appointment, escalate_to_staff,
]
WRITE_TOOLS = {"book_appointment", "reschedule_appointment", "cancel_appointment"}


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
    if not open_times:
        return f"No open times on {date}. Call find_open_slots without a date to see open days."
    return f"{time} is not open on {date}. Open times: {', '.join(open_times)}."


async def run_tool(name: str, args: dict[str, Any], api: ClinicApi) -> tuple[dict[str, Any], dict | None]:
    """Returns (result for the AI, pending action or None)."""
    try:
        if name == "get_clinic_info":
            info = await api.clinic_info()
            info.pop("doctors", None)
            return {"ok": True, **info}, None

        if name == "list_doctors":
            info = await api.clinic_info()
            return {"ok": True, "doctors": info["doctors"]}, None

        if name == "find_open_slots":
            a = find_open_slots(**args)
            if a.date:
                if not re.match(DATE, a.date):
                    return _err("Use date YYYY-MM-DD."), None
                slots = await api.open_slots(a.doctor_id, a.date)
                return {"ok": True, "date": a.date, "open_times": [local_hhmm(s["startsAt"]) for s in slots]}, None
            return {"ok": True, "open_days": await api.open_days(a.doctor_id)}, None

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
            pending = {
                "type": "book", "doctor_id": a.doctor_id, "doctor_name": doctor["name"],
                "specialty": doctor["specialty"], "fee": doctor["feeInr"],
                "starts_at": slot["startsAt"], "patient_name": name_clean, "patient_phone": phone,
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
