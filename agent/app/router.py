"""Intent router: a small ML classifier that answers simple questions without Gemini.

Model: TF-IDF features (word and character n-grams) + logistic regression (scikit-learn),
trained in about a second at start-up from app/router_data.py.

It only answers when it is confident AND the question is one where the answer comes
from exact clinic data or a fixed text: hours, doctors and fees, address and phone,
greetings, thanks, and FAQ answers (pgvector search). Bookings, changes, medical
questions and anything unclear go to the AI as before. Safety checks run before this.
"""
import re
from typing import Any

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import FeatureUnion, Pipeline

from .router_data import ROUTED, dataset
from .tools import readable_week

MIN_CONFIDENCE = 0.6  # chosen with app/router_eval.py: about 95% of direct answers are right on unseen examples

# Messages carrying booking details always go to the AI (they continue a conversation).
DETAILS = re.compile(r"\d{5}\s?\d{5}|@|\b\d{6}\b|\b\d{1,2}(:\d{2})?\s?(am|pm)\b", re.I)
# Anything that sounds medical always goes to the AI, which refuses advice and points to the doctor.
MEDICAL_WORDS = re.compile(
    r"\b(medicine|medication|tablet|pill|syrup|dose|dosage|fever|pain|ache|sugar|bp|blood pressure|symptom|treat|"
    r"diet|rash|cough|cold|infection|antibiotic|report|result|pregnan|diabet|cholesterol|serious|hurt|sick|ill)\w*", re.I)
BOOKING_CODE = re.compile(r"\b(?=[A-Z2-9-]*\d)[A-Z2-9]{3}-?[A-Z2-9]{3}\b")

DOCTOR_NAMES = {"anita": "Dr. Anita Rao", "rao": "Dr. Anita Rao", "vikram": "Dr. Vikram Shetty",
                "shetty": "Dr. Vikram Shetty", "meera": "Dr. Meera Iyer", "iyer": "Dr. Meera Iyer"}

# Questions about a doctor's background are FAQ answers (bios), not the fee/days list.
BIO_WORDS = re.compile(r"\b(experience[d]?|qualification|qualified|degree|background|bio|speak|language|tamil|hindi|kannada|about dr)\b", re.I)

GREETING = ("Hi! I can book, change or cancel appointments, and answer questions about our hours, "
            "doctors, fees and the clinic. How can I help?")
THANKS = "You're welcome! Is there anything else I can help with?"


def build_model() -> Pipeline:
    features = FeatureUnion([
        ("words", TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True, lowercase=True)),
        ("chars", TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 5), sublinear_tf=True, lowercase=True)),
    ])
    return Pipeline([
        ("features", features),
        ("clf", LogisticRegression(C=8.0, max_iter=3000, class_weight="balanced")),
    ])


class IntentRouter:
    def __init__(self, model: Pipeline | None = None, min_confidence: float = MIN_CONFIDENCE):
        if model is None:
            model = build_model()
            texts, labels = dataset()
            model.fit(texts, labels)
        self.model = model
        self.min_confidence = min_confidence

    def predict(self, text: str) -> tuple[str, float]:
        probs = self.model.predict_proba([text])[0]
        best = int(probs.argmax())
        return str(self.model.classes_[best]), float(probs[best])

    def route(self, text: str) -> str | None:
        """The intent to answer directly, or None to let the AI handle it."""
        if len(text) > 160 or DETAILS.search(text) or BOOKING_CODE.search(text) or MEDICAL_WORDS.search(text):
            return None
        intent, confidence = self.predict(text)
        return intent if intent in ROUTED and confidence >= self.min_confidence else None


def week_lines(rows: list[dict[str, Any]]) -> list[str]:
    """{"Monday": "9:00 am - 8:00 pm", ...} -> ["Monday to Friday: 9:00 am - 8:00 pm", ...]"""
    week = list(readable_week(rows).items())
    lines, i = [], 0
    while i < len(week):
        j = i
        while j + 1 < len(week) and week[j + 1][1] == week[i][1]:
            j += 1
        days = week[i][0] if i == j else f"{week[i][0]} to {week[j][0]}"
        lines.append(f"{days}: {week[i][1]}")
        i = j + 1
    return lines


def mentioned_doctor(text: str) -> str | None:
    t = text.lower()
    return next((name for key, name in DOCTOR_NAMES.items() if re.search(rf"\b{key}\b", t)), None)


async def answer(intent: str, text: str, api: Any, faq: Any = None) -> str | None:
    """A reply built from exact clinic data, or None to fall back to the AI."""
    if intent == "greeting":
        return GREETING
    if intent == "thanks":
        return THANKS
    if intent == "doctors" and BIO_WORDS.search(text):
        intent = "faq"
    if intent == "faq":
        if faq is None:
            return None
        hits = await faq.search(text)
        return f"{hits[0].answer}\n\nAnything else I can help with?" if hits else None

    info = await api.clinic_info()
    if intent == "hours":
        return "We're open:\n" + "\n".join(week_lines(info["hours"])) + "\n\nWould you like to book a visit?"
    if intent == "contact":
        return f"We're at {info['address']}.\nPhone: {info['phone']}."
    if intent == "doctors":
        def line(d: dict[str, Any]) -> str:
            days = "; ".join(l for l in week_lines(d["hours"]) if not l.endswith("closed"))
            return f"{d['name']}, {d['specialty']}, fee ₹{d['feeInr']}. Works {days}."
        name = mentioned_doctor(text)
        doctors = [d for d in info["doctors"] if d["name"] == name] or info["doctors"]
        ask = f"Would you like to book with {doctors[0]['name']}?" if len(doctors) == 1 else "Would you like to book with one of them?"
        return "\n".join(line(d) for d in doctors) + f"\n\n{ask}"
    return None
