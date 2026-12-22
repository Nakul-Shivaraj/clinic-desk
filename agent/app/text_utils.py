"""Small helpers: phone numbers, codes, clinic time. Mirrors web/lib/*.ts."""
import re
from datetime import datetime, timedelta, timezone

IST = timezone(timedelta(hours=5, minutes=30))  # India has no daylight saving


def normalize_indian_mobile(raw: str) -> str | None:
    digits = re.sub(r"[\s\-().]", "", raw or "")
    if digits.startswith("+"):
        digits = digits[1:]
    if not digits.isdigit():
        return None
    if len(digits) == 14 and digits.startswith("0091"):
        digits = digits[4:]
    elif len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    elif len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]
    return digits if re.fullmatch(r"[6-9]\d{9}", digits) else None


def format_mobile(d: str) -> str:
    return f"{d[:5]} {d[5:]}"


def format_code(code: str) -> str:
    return f"{code[:3]}-{code[3:]}"


def parse_utc(iso: str) -> datetime:
    return datetime.fromisoformat(iso.replace("Z", "+00:00"))


def local_hhmm(iso: str) -> str:
    return parse_utc(iso).astimezone(IST).strftime("%H:%M")


def pretty_when(iso: str) -> str:
    """'Wed, 23 Dec 2026 at 9:15 am'"""
    t = parse_utc(iso).astimezone(IST)
    clock = t.strftime("%I:%M %p").lstrip("0").lower()
    return f"{t.strftime('%a, %d %b %Y').replace(' 0', ' ')} at {clock}"


def now_ist() -> datetime:
    return datetime.now(IST)
