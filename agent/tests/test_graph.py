import uuid

import pytest
from langgraph.checkpoint.memory import InMemorySaver

from app.graph import BUSY_REPLY, NOT_DONE_REPLY, build_graph, chat_turn
from app.safety import EMERGENCY_REPLY, MEDICAL_REPLY, SELF_HARM_REPLY

from .fakes import CODE, MON, NOW, FakeClinicApi, FakeLLM, call


@pytest.fixture
def api():
    return FakeClinicApi()


def make(llm, api):
    graph = build_graph(llm, api, InMemorySaver(), now=lambda: NOW)
    tid = str(uuid.uuid4())

    async def say(text):
        return await chat_turn(graph, tid, text)

    return say


BOOK = dict(doctor_id=1, date=MON, time="09:15", patient_name="Asha Rao", patient_phone="+91 98450 12345",
            patient_email="asha@example.com")


async def test_emergency_never_reaches_the_ai(api):
    llm = FakeLLM([])  # would fail if called
    say = make(llm, api)
    r = await say("My dad has chest pain and can't breathe")
    assert {k: r[k] for k in ("reply", "kind", "quick_replies")} == {"reply": EMERGENCY_REPLY, "kind": "safety", "quick_replies": []}
    assert llm.calls == 0


async def test_self_harm_gets_fixed_reply(api):
    llm = FakeLLM([])
    r = await make(llm, api)("I want to end my life")
    assert r["reply"] == SELF_HARM_REPLY and "14416" in r["reply"] and "112" in r["reply"]
    assert llm.calls == 0


async def test_books_only_with_the_emailed_code(api):
    llm = FakeLLM([
        call("find_open_slots", doctor_id=1, date=MON),
        "Dr. Anita has 9:00, 9:15, 9:30 and 10:00 am. Which one, and your name and phone?",
        call("book_appointment", **BOOK),
    ])
    say = make(llm, api)
    r1 = await say("Can I see Dr Anita on Monday?")
    assert "9:15" in r1["reply"]

    r2 = await say("9:15, Asha Rao, 98450 12345, asha@example.com")
    assert r2["kind"] == "code" and r2["quick_replies"] == ["New code", "No"]
    assert "Dr. Anita Rao" in r2["reply"] and "9:15 am" in r2["reply"] and "98450 12345" in r2["reply"]
    assert "as***@example.com" in r2["reply"] and api.codes_sent == ["asha@example.com"]
    assert api.write_calls == []  # nothing booked yet

    calls_before = llm.calls
    r_yes = await say("Yes")  # a yes is not enough for a new booking: the code is needed
    assert r_yes["kind"] == "code" and api.write_calls == []
    r_wrong = await say("111111")
    assert "didn't match" in r_wrong["reply"] and api.write_calls == []
    r_new = await say("new code")
    assert "Sent a new code" in r_new["reply"] and len(api.codes_sent) == 2
    r3 = await say(f"code is {CODE[:3]} {CODE[3:]}")
    assert r3["kind"] == "result" and "Booked!" in r3["reply"]
    assert api.write_calls == ["book"]
    assert llm.calls == calls_before  # code did the booking, not the AI


async def test_no_means_not_booked(api):
    say = make(FakeLLM([call("book_appointment", **BOOK)]), api)
    await say("Book Dr Anita Monday 9:15 for Asha Rao 9845012345")
    r = await say("no")
    assert r["reply"] == NOT_DONE_REPLY
    assert api.write_calls == []


async def test_anything_but_yes_drops_the_pending_booking(api):
    llm = FakeLLM([call("book_appointment", **BOOK), "Sure, which time instead?"])
    say = make(llm, api)
    await say("Book Dr Anita Monday 9:15 for Asha Rao 9845012345")
    r = await say("yes but can you make it later?")
    assert r["reply"] == "Sure, which time instead?"
    r = await say(CODE)  # a late code must not book the old proposal
    assert api.write_calls == []


async def test_ai_cannot_invent_a_slot(api):
    llm = FakeLLM([
        call("book_appointment", **{**BOOK, "time": "11:45"}),
        lambda msgs: "That time isn't open. " + ("ok" if "not open" in msgs[-1].content else "??"),
    ])
    r = await make(llm, api)("Book 11:45 Monday with Dr Anita, Asha Rao 9845012345")
    assert r["kind"] == "ai" and r["reply"].endswith("ok")
    assert api.write_calls == []


async def test_slot_taken_between_proposal_and_yes(api):
    say = make(FakeLLM([call("book_appointment", **BOOK)]), api)
    await say("Book it")
    api.open[(1, MON)].remove("09:15")  # someone else took it meanwhile
    r = await say(CODE)
    assert "just taken" in r["reply"]


async def test_cancel_needs_code_and_matching_phone(api):
    b = await api.book(1, (await api.open_slots(1, MON))[0]["startsAt"], "Asha", "9845012345", "a@example.com", CODE)
    api.write_calls.clear()
    llm = FakeLLM([
        call("cancel_appointment", booking_code=b["bookingCode"], phone="9000000000"),
        lambda msgs: "Hmm: " + msgs[-1].content,
        call("cancel_appointment", booking_code=b["bookingCode"], phone="98450 12345"),
    ])
    say = make(llm, api)
    r = await say(f"cancel {b['bookingCode']} phone 9000000000")
    assert "No booking found" in r["reply"]
    r = await say(f"sorry, phone is 98450 12345")
    assert r["kind"] == "confirm"
    r = await say("yes")
    assert api.write_calls == ["cancel"] and "cancelled" in r["reply"]


async def test_medical_advice_is_replaced(api):
    r = await make(FakeLLM(["For a fever take 500 mg paracetamol."]), api)("What should I take for fever?")
    assert r["reply"] == MEDICAL_REPLY


async def test_ai_errors_give_a_friendly_reply(api):
    r = await make(FakeLLM([RuntimeError("429 quota")]), api)("hi")
    assert {k: r[k] for k in ("reply", "kind", "quick_replies")} == {"reply": BUSY_REPLY, "kind": "error", "quick_replies": []}


async def test_safety_check_also_clears_a_pending_booking(api):
    say = make(FakeLLM([call("book_appointment", **BOOK)]), api)
    await say("Book it")
    await say("I want to kill myself")
    r = await say(CODE)  # must NOT book now
    assert api.write_calls == []


async def test_escalate_to_staff_creates_callback(api):
    llm = FakeLLM([
        call("escalate_to_staff", patient_name="Ravi", patient_phone="9845012345", reason="Question about medicine"),
        "I've asked our staff to call you back.",
    ])
    r = await make(llm, api)("Can someone call me about my medicine? Ravi 9845012345")
    assert api.callbacks and api.callbacks[0]["reason"] == "Question about medicine"
    assert "call you back" in r["reply"]


async def test_falls_back_to_second_model_when_first_is_busy(api):
    busy = FakeLLM([RuntimeError("503 UNAVAILABLE: high demand")])
    slow = FakeLLM([RuntimeError("504 DEADLINE_EXCEEDED")])
    backup = FakeLLM(["Hello! How can I help?"])
    graph = build_graph(busy, api, InMemorySaver(), now=lambda: NOW, fallback_llms=[slow, backup])
    r = await chat_turn(graph, str(uuid.uuid4()), "hi")
    assert {k: r[k] for k in ("reply", "kind", "quick_replies")} == {"reply": "Hello! How can I help?", "kind": "ai", "quick_replies": []}
    assert (busy.calls, slow.calls, backup.calls) == (1, 1, 1)


async def test_all_models_failing_gives_friendly_reply(api):
    llms = [FakeLLM([RuntimeError("503")]) for _ in range(3)]
    graph = build_graph(llms[0], api, InMemorySaver(), now=lambda: NOW, fallback_llms=llms[1:])
    r = await chat_turn(graph, str(uuid.uuid4()), "hi")
    assert r["reply"] == BUSY_REPLY


async def test_ai_cannot_pick_another_time_after_a_failed_booking(api):
    llm = FakeLLM([
        call("book_appointment", **{**BOOK, "time": "11:45"}),  # not open
        call("book_appointment", **{**BOOK, "time": "09:30"}),  # AI tries its own choice: blocked
        lambda msgs: "11:45 isn't open. Would 9:30 or 10:00 work?" if "Not allowed yet" in msgs[-1].content else "??",
    ])
    say = make(llm, api)
    r = await say("Book Dr Anita Monday 11:45, Asha Rao 9845012345")
    assert r["kind"] == "ai" and r["reply"].startswith("11:45 isn't open")
    await say(CODE)  # nothing pending, so nothing is booked
    assert api.write_calls == []


async def test_patient_can_choose_after_a_failed_booking(api):
    llm = FakeLLM([
        call("book_appointment", **{**BOOK, "time": "11:45"}),
        "11:45 isn't open. Would 9:30 or 10:00 work?",
        call("book_appointment", **{**BOOK, "time": "09:30"}),  # next message: patient chose
    ])
    say = make(llm, api)
    await say("Book Dr Anita Monday 11:45, Asha Rao 9845012345")
    r = await say("9:30 please")
    assert r["kind"] == "code"
    await say(CODE)
    assert api.write_calls == ["book"]


class SlowLLM:
    """A model that takes `seconds` to answer."""

    def __init__(self, seconds: float, reply: str = "late"):
        self.seconds, self.reply, self.calls = seconds, reply, 0

    def bind_tools(self, tools):
        return self

    async def ainvoke(self, messages):
        import asyncio
        from langchain_core.messages import AIMessage
        self.calls += 1
        await asyncio.sleep(self.seconds)
        return AIMessage(self.reply)


async def test_slow_ai_still_gets_an_answer_in_time(api):
    import time
    from app.graph import SLOW_REPLY
    slow = SlowLLM(5)
    graph = build_graph(slow, api, InMemorySaver(), now=lambda: NOW, fallback_llms=[SlowLLM(5)], turn_budget_s=2.5)
    start = time.monotonic()
    r = await chat_turn(graph, str(uuid.uuid4()), "hi")
    assert time.monotonic() - start < 3.2  # well inside the budget, not 10 s
    assert r["kind"] == "error" and r["reply"] in (SLOW_REPLY, BUSY_REPLY)


async def test_budget_covers_the_whole_turn_not_each_step(api):
    import time
    # first AI step uses most of the budget on a tool call, the second step must not get a fresh budget
    class StepLLM(SlowLLM):
        async def ainvoke(self, messages):
            import asyncio
            self.calls += 1
            if self.calls == 1:
                await asyncio.sleep(1.5)
                return call("list_doctors")
            await asyncio.sleep(5)
            return AIMessage_("too late")

    from langchain_core.messages import AIMessage as AIMessage_
    graph = build_graph(StepLLM(0), api, InMemorySaver(), now=lambda: NOW, turn_budget_s=3)
    start = time.monotonic()
    r = await chat_turn(graph, str(uuid.uuid4()), "who are the doctors?")
    assert time.monotonic() - start < 3.6
    assert r["kind"] == "error"


async def test_model_that_hit_its_limit_is_skipped_next_time(api):
    from app.graph import cooldown_for
    assert cooldown_for("429 RESOURCE_EXHAUSTED: quota exceeded per day") == 3600
    assert cooldown_for("429 RESOURCE_EXHAUSTED") == 60
    assert cooldown_for("503 UNAVAILABLE") == 30
    limited = FakeLLM([RuntimeError("429 RESOURCE_EXHAUSTED"), "never used"])
    backup = FakeLLM(["first answer", "second answer"])
    graph = build_graph(limited, api, InMemorySaver(), now=lambda: NOW, fallback_llms=[backup])
    tid = str(uuid.uuid4())
    assert (await chat_turn(graph, tid, "hi"))["reply"] == "first answer"
    assert (await chat_turn(graph, tid, "hello again"))["reply"] == "second answer"
    assert limited.calls == 1  # not tried again during its cool-down
