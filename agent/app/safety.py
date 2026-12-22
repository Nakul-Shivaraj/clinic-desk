"""Fixed safety checks. These run BEFORE the AI sees a message, and the
replies are written by people, not generated."""
import re

EMERGENCY_REPLY = (
    "This sounds like it could be an emergency. Please call 112 now or go to the "
    "nearest emergency room. If it isn't urgent, I can still help you book an appointment."
)

SELF_HARM_REPLY = (
    "I'm really sorry you're going through this. You don't have to face it alone. "
    "Please call Tele-MANAS on 14416 (free, any time, day or night) to talk to someone now, "
    "or call 112 if you are in immediate danger.\n\n"
    "If you'd like, our clinic staff can also call you back. Just share your name and phone number."
)

MEDICAL_REPLY = (
    "I can't give medical advice, so please ask the doctor about this. "
    "I can book you an appointment, or ask our staff to call you back. Which would you like?"
)

# Word boundaries (\b) matter: "accidentally" must not match "accident",
# "benefits" must not match "fits", "end my booking" must not match "end my life".
_SELF_HARM = [
    r"\bkill(ing)? myself\b",
    r"\bend(ing)? my (own )?life\b",
    r"\bend(ing)? it all\b",
    r"\btake my (own )?life\b",
    r"\bsuicid(e|al)\b",
    r"\b(want|wanna|going) to die\b",
    r"\bdon'?t want to (live|be alive)\b",
    r"\bno reason to live\b",
    r"\bbetter off dead\b",
    r"\bself[- ]?harm(ing)?\b",
    r"\b(hurt(ing)?|harm(ing)?|cut(ting)?) myself\b",
]

_EMERGENCY = [
    r"\bchest pain\b",
    r"\bheart attack\b",
    r"\bstroke\b",
    r"\b(can'?t|cannot|can not|not able to|unable to|difficulty|trouble|struggling to) breath(e|ing)\b",
    r"\bnot breathing\b",
    r"\bstopped breathing\b",
    r"\bunconscious\b",
    r"\bpassed out\b",
    r"\bfainted\b",
    r"\bnot waking up\b",
    r"\b(heavy|severe|lots of|a lot of) bleeding\b",
    r"\bbleeding (a lot|heavily|badly|won'?t stop|that won'?t stop)\b",
    r"\bwon'?t stop bleeding\b",
    r"\bseizures?\b",
    r"\bhaving (a )?fits?\b",
    r"\boverdos(e|ed)\b",
    r"\b(swallowed|drank|ate) (poison|bleach|pesticide|acid)\b",
    r"(?<!food )\bpoison(ed|ing)\b",
    r"\b(road |car |bike )?accident\b",
    r"\bsevere burns?\b",
    r"\b(snake|dog) bite\b",
    r"\bchoking\b",
    r"\bambulance\b",
    r"\b(it'?s|this is|its) an emergency\b",
    r"\bmedical emergency\b",
]

_SELF_HARM_RE = re.compile("|".join(_SELF_HARM))
_EMERGENCY_RE = re.compile("|".join(_EMERGENCY))


def _normalize(text: str) -> str:
    t = text.lower().replace("\u2019", "'").replace("\u2018", "'")
    return re.sub(r"\s+", " ", t)


def check_message(text: str) -> str | None:
    """Returns 'self_harm', 'emergency' or None. Self-harm wins (its reply includes 112 too)."""
    t = _normalize(text)
    if _SELF_HARM_RE.search(t):
        return "self_harm"
    if _EMERGENCY_RE.search(t):
        return "emergency"
    return None


# Safety net on the AI's OWN replies: if it ever drifts into medical advice
# (doses, "you should take ...", "it's not serious"), replace the reply.
_ADVICE_OUT = re.compile(
    r"\b\d+(\.\d+)?\s?(mg|mcg|ml|milligrams?|tablets?|capsules?|drops|puffs)\b"
    r"|\byou should take\b|\btry taking\b|\btake (some|an?|one|two)\b.*\b(tablet|pill|medicine|paracetamol|ibuprofen|antibiotic)"
    r"|\b(it'?s|it is|this is) (probably |likely |most likely )?(nothing serious|not serious|not dangerous|harmless)\b"
    r"|\bdon'?t worry,? it'?s\b",
    re.IGNORECASE,
)


def looks_like_medical_advice(reply: str) -> bool:
    return bool(_ADVICE_OUT.search(reply))
