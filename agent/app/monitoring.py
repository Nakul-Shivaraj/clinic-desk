"""Sentry error tracking (free plan). Off unless SENTRY_DSN is set.
Patient data stays here: no request bodies, local variables or user info are sent,
and phone numbers / emails in error text are masked."""
import os
import re
from typing import Any

PHONE = re.compile(r"\b[6-9]\d{4}\s?\d{5}\b")
EMAIL = re.compile(r"[^\s@\"']+@[^\s@\"']+\.[a-z]{2,}", re.I)


def scrub_text(s: str) -> str:
    return EMAIL.sub("[email]", PHONE.sub("[phone]", s))


def scrub_event(event: dict[str, Any], _hint: Any = None) -> dict[str, Any]:
    event.pop("user", None)
    req = event.get("request")
    if isinstance(req, dict):
        for k in ("data", "cookies", "query_string", "env"):
            req.pop(k, None)
        req["headers"] = {k: v for k, v in (req.get("headers") or {}).items() if k.lower() == "user-agent"}
    for ex in (event.get("exception") or {}).get("values") or []:
        if ex.get("value"):
            ex["value"] = scrub_text(ex["value"])
    if isinstance(event.get("logentry"), dict) and event["logentry"].get("message"):
        event["logentry"]["message"] = scrub_text(event["logentry"]["message"])
    return event


def init_sentry() -> bool:
    dsn = os.getenv("SENTRY_DSN")
    if not dsn:
        return False
    import sentry_sdk

    sentry_sdk.init(
        dsn=dsn,
        environment=os.getenv("SENTRY_ENVIRONMENT", "production"),
        send_default_pii=False,
        include_local_variables=False,  # chat text could be in local variables
        max_request_body_size="never",
        traces_sample_rate=0,  # errors only
        before_send=scrub_event,
    )
    return True
