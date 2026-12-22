"""Plain code (not the AI) decides whether the patient said yes."""
import re

_YES = {
    "yes", "y", "yeah", "yep", "yup", "sure", "ok", "okay", "confirm", "confirmed", "correct",
    "yes please", "yes book it", "book it", "please book it", "yes confirm", "go ahead",
    "yes go ahead", "thats right", "that is right", "yes thats right", "yes correct", "ok book it",
    "okay book it", "sounds good", "yes do it", "do it", "please do", "yes please do",
}
_NO = {
    "no", "n", "nope", "no thanks", "no thank you", "dont", "do not", "stop", "not now",
    "no dont", "no do not", "wait", "no wait", "never mind", "nevermind", "leave it",
}


def _clean(text: str) -> str:
    t = text.lower().replace("\u2019", "'").replace("'", "")
    t = re.sub(r"[^a-z ]+", " ", t)
    return re.sub(r"\s+", " ", t).strip()


def is_clear_yes(text: str) -> bool:
    return _clean(text) in _YES


def is_clear_no(text: str) -> bool:
    return _clean(text) in _NO
