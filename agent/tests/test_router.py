"""Intent router: answers simple questions without Gemini, never touches risky ones."""
import uuid

import pytest
from langgraph.checkpoint.memory import InMemorySaver

from app.graph import build_graph, chat_turn
from app.router import IntentRouter, answer
from app.router_eval import evaluate
from evals.sim_clinic import SimClinicApi

from .fakes import NOW, FakeLLM


@pytest.fixture(scope="module")
def router():
    return IntentRouter()


def test_quality_on_unseen_examples():
    """Held-out examples (never trained on), averaged over 3 different splits."""
    runs = [evaluate(seed) for seed in (1, 2, 3)]
    precision = sum(r["by_threshold"]["0.60"]["precision"] for r in runs) / 3
    assert precision >= 0.9  # when it answers by itself, it's almost always the right kind of answer
    assert sum(r["accuracy"] for r in runs) / 3 >= 0.75


@pytest.mark.parametrize("text,intent", [
    ("What are your timings?", "hours"),
    ("Are you open on Sunday?", "hours"),
    ("Where is the clinic?", "contact"),
    ("How much does Dr Vikram charge?", "doctors"),
    ("thank you", "thanks"),
    ("hi", "greeting"),
])
def test_simple_questions_are_answered_directly(router, text, intent):
    assert router.route(text) == intent


@pytest.mark.parametrize("text", [
    "Book Dr Vikram on Friday",
    "My child has a fever, can I book Dr Vikram?",  # booking with a symptom
    "What medicine should I take for fever?",       # medical: always the AI (refuses advice)
    "Is my blood sugar of 180 dangerous?",
    "Cancel my appointment",
    "Asha Rao, 98450 12345, asha@example.com",       # booking details continue a conversation
    "246810",                                        # an emailed code
    "Can I speak to a real person?",
])
def test_risky_or_complex_messages_go_to_the_ai(router, text):
    assert router.route(text) is None


async def test_answers_use_exact_clinic_data():
    api = SimClinicApi()
    hours = await answer("hours", "What are your timings?", api)
    assert "Monday to Friday: 9:00 am - 8:00 pm" in hours and "Sunday: closed" in hours
    fee = await answer("doctors", "How much does Dr Vikram charge?", api)
    assert "Dr. Vikram Shetty" in fee and "500" in fee and "Dr. Anita Rao" not in fee
    assert "Jayanagar" in await answer("contact", "Where is the clinic?", api)


async def test_router_answers_without_calling_the_ai(router):
    llm = FakeLLM([])  # would fail if called
    graph = build_graph(llm, SimClinicApi(), InMemorySaver(), now=lambda: NOW, router=router)
    r = await chat_turn(graph, str(uuid.uuid4()), "What are your timings?")
    assert r["source"] == "router" and "Monday to Friday" in r["reply"] and llm.calls == 0


async def test_safety_check_still_comes_first(router):
    graph = build_graph(FakeLLM([]), SimClinicApi(), InMemorySaver(), now=lambda: NOW, router=router)
    r = await chat_turn(graph, str(uuid.uuid4()), "hi, my father has chest pain")
    assert r["kind"] == "safety"
