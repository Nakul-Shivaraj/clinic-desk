"""Which dates and times did the patient actually ask for?

Used as a code guard: the AI may only propose a booking on a day/time the
patient named. "Thursday" means the coming Thursday, not one a week later.
If the patient's message names no day (or no time), there is nothing to check.
"""
import re
from datetime import date, timedelta

_WEEKDAYS = {  # Python: Monday = 0
    "monday": 0, "mon": 0, "tuesday": 1, "tue": 1, "tues": 1, "wednesday": 2, "wed": 2,
    "thursday": 3, "thu": 3, "thur": 3, "thurs": 3, "friday": 4, "fri": 4,
    "saturday": 5, "sat": 5, "sunday": 6, "sun": 6,
}
_MONTHS = {m: i for i, m in enumerate(
    ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], start=1)}
_MONTH_RE = r"(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*"


def _norm(text: str) -> str:
    return re.sub(r"\s+", " ", text.lower().replace("\u2019", "'"))


def _safe_date(y: int, m: int, d: int) -> date | None:
    try:
        return date(y, m, d)
    except ValueError:
        return None


def dates_asked(text: str, today: date) -> set[date] | None:
    t = _norm(text)
    found: set[date] = set()
    if "day after tomorrow" in t:
        found.add(today + timedelta(days=2))
        t = t.replace("day after tomorrow", " ")
    if re.search(r"\btomorrow\b", t):
        found.add(today + timedelta(days=1))
    if re.search(r"\btoday\b|\btonight\b", t):
        found.add(today)
    for m in re.finditer(r"\b(next )?(" + "|".join(_WEEKDAYS) + r")\b", t):
        ahead = (_WEEKDAYS[m.group(2)] - today.weekday()) % 7
        found.add(today + timedelta(days=ahead))
        if m.group(1) or ahead == 0:  # "next Thursday" / same weekday as today: either week
            found.add(today + timedelta(days=ahead + 7))
    explicit = [
        (r"\b(\d{1,2})(?:st|nd|rd|th)? " + _MONTH_RE + r"\b", lambda m: _with_year(int(m.group(1)), _MONTHS[m.group(2)], today)),
        (r"\b" + _MONTH_RE + r" (\d{1,2})(?:st|nd|rd|th)?\b", lambda m: _with_year(int(m.group(2)), _MONTHS[m.group(1)], today)),
        (r"\b(\d{4})-(\d{2})-(\d{2})\b", lambda m: {d} if (d := _safe_date(int(m.group(1)), int(m.group(2)), int(m.group(3)))) else set()),
    ]
    for pattern, to_dates in explicit:
        for m in re.finditer(pattern, t):
            found |= to_dates(m)
        t = re.sub(pattern, " ", t)  # so "Jan 17th" isn't read again as "the 17th"
    # "the 17th" is a date, but "the 3rd one" / "2nd option" picks from a list.
    for m in re.finditer(r"\b(\d{1,2})(?:st|nd|rd|th)\b(?!\s*(?:one|option|slot|time|choice|opening|in the list|from))", t):
        # "the 17th": this month or next
        day = int(m.group(1))
        for d in (_safe_date(today.year, today.month, day),
                  _safe_date(today.year + (today.month == 12), today.month % 12 + 1, day)):
            if d:
                found.add(d)
    return found or None


def _with_year(day: int, month: int, today: date) -> set[date]:
    out = set()
    for y in (today.year, today.year + 1):
        if (d := _safe_date(y, month, day)) and d >= today - timedelta(days=1):
            out.add(d)
            break
    return out


def times_asked(text: str) -> set[str] | None:
    """'5 pm' -> {'17:00'}, '10:30' -> {'10:30', '22:30'}, 'at 11' -> {'11:00', '23:00'}"""
    t = _norm(text)
    found: set[str] = set()

    def add(h: int, mi: int, ampm: str | None) -> None:
        if not (0 <= mi < 60 and 0 <= h <= 23):
            return
        if ampm:
            if h > 12:
                return
            h = (h % 12) + (12 if ampm.startswith("p") else 0)
            found.add(f"{h:02d}:{mi:02d}")
        else:
            found.add(f"{h:02d}:{mi:02d}")
            if 1 <= h <= 11:
                found.add(f"{h + 12:02d}:{mi:02d}")

    for m in re.finditer(r"\b(\d{1,2})[:.](\d{2})\s*(a\.?m\.?|p\.?m\.?)?(?![\d])", t):
        add(int(m.group(1)), int(m.group(2)), m.group(3))
    for m in re.finditer(r"(?<![:.\d])\b(\d{1,2})\s*(a\.?m\.?|p\.?m\.?)(?![a-z])", t):
        add(int(m.group(1)), 0, m.group(2))
    for m in re.finditer(r"\b(?:at|around|by) (\d{1,2})\b(?![:.\d]| ?(?:a\.?m|p\.?m|st|nd|rd|th))", t):
        add(int(m.group(1)), 0, None)
    return found or None
