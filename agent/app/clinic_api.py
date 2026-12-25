"""Talks to the Next.js API. ALL booking rules live there; the agent never
writes to the database itself."""
from typing import Any, Protocol

import httpx


class ClinicApiError(Exception):
    def __init__(self, status: int, message: str, code: str | None = None):
        super().__init__(message)
        self.status = status
        self.message = message
        self.code = code


class ClinicApi(Protocol):
    async def clinic_info(self) -> dict[str, Any]: ...
    async def open_days(self, doctor_id: int) -> list[dict[str, Any]]: ...
    async def open_slots(self, doctor_id: int, date: str) -> list[dict[str, Any]]: ...
    async def find_booking(self, code: str, phone: str) -> dict[str, Any]: ...
    async def start_verification(self, email: str) -> dict[str, Any]: ...
    async def book(self, doctor_id: int, starts_at: str, name: str, phone: str, email: str, code: str) -> dict[str, Any]: ...
    async def reschedule(self, code: str, phone: str, new_starts_at: str) -> dict[str, Any]: ...
    async def cancel(self, code: str, phone: str) -> dict[str, Any]: ...
    async def create_callback(self, name: str, phone: str, reason: str) -> dict[str, Any]: ...


class HttpClinicApi:
    def __init__(self, base_url: str, agent_key: str, client: httpx.AsyncClient | None = None):
        self._client = client or httpx.AsyncClient(
            base_url=base_url,
            headers={"x-agent-key": agent_key},  # lets the API tag bookings as "chat"
            timeout=httpx.Timeout(15.0),
        )

    async def aclose(self) -> None:
        await self._client.aclose()

    async def _req(self, method: str, path: str, **kw: Any) -> Any:
        res = await self._client.request(method, path, **kw)
        data = res.json() if res.content else {}
        if res.status_code >= 400:
            raise ClinicApiError(res.status_code, data.get("error", "Request failed."), data.get("code"))
        return data

    async def clinic_info(self):
        return await self._req("GET", "/api/clinic")

    async def open_days(self, doctor_id):
        return await self._req("GET", "/api/slots/days", params={"doctorId": doctor_id})

    async def open_slots(self, doctor_id, date):
        return await self._req("GET", "/api/slots", params={"doctorId": doctor_id, "date": date})

    async def find_booking(self, code, phone):
        return await self._req("POST", "/api/bookings/find", json={"code": code, "phone": phone})

    async def start_verification(self, email):
        return await self._req("POST", "/api/verify/start", json={"email": email})

    async def book(self, doctor_id, starts_at, name, phone, email, code):
        return await self._req(
            "POST", "/api/bookings",
            json={"doctorId": doctor_id, "startsAt": starts_at, "patientName": name, "patientPhone": phone,
                  "patientEmail": email, "emailCode": code},
        )

    async def reschedule(self, code, phone, new_starts_at):
        return await self._req(
            "POST", "/api/bookings/reschedule", json={"code": code, "phone": phone, "newStartsAt": new_starts_at}
        )

    async def cancel(self, code, phone):
        return await self._req("POST", "/api/bookings/cancel", json={"code": code, "phone": phone})

    async def create_callback(self, name, phone, reason):
        return await self._req(
            "POST", "/api/callbacks", json={"patientName": name, "patientPhone": phone, "reason": reason}
        )
