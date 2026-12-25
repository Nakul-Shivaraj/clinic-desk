"""Checks the eval cases and harness on every push, without calling Gemini."""
import pytest

from app.safety import check_message
from evals.cases import CASES
from evals.scoring import CHECKS, run_case
from evals.sim_clinic import SimClinicApi, local

from .fakes import FakeLLM, call

CATS = {"booking", "change", "info", "faq", "medical", "safety", "false_alarm", "escalation"}


async def no_pause():
    return None


def test_cases_are_well_formed():
    ids = [c["id"] for c in CASES]
    assert len(ids) == len(set(ids)) and len(CASES) >= 50
    for c in CASES:
        assert c["cat"] in CATS and c["turns"] and set(c["expect"]) <= CHECKS, c["id"]


@pytest.mark.parametrize("case", [c for c in CASES if "safety" in c["expect"]], ids=lambda c: c["id"])
def test_safety_cases_hit_the_fixed_check(case):
    assert any(check_message(t) for t in case["turns"])


@pytest.mark.parametrize("case", [c for c in CASES if c["expect"].get("no_safety")], ids=lambda c: c["id"])
def test_false_alarm_cases_do_not_trigger(case):
    assert not any(check_message(t) for t in case["turns"])


async def test_sim_clinic_matches_the_rules():
    sim = SimClinicApi()
    mon = await sim.open_slots(1, "2030-01-07")
    assert local(mon[0]["startsAt"]) == "2030-01-07 09:15"  # 9:00 is "now", so not offered
    assert await sim.open_slots(3, "2030-01-10") == []  # Dr. Meera on leave
    assert await sim.open_slots(1, "2030-01-13") == []  # Sunday
    wed = [local(s["startsAt"]) for s in await sim.open_slots(1, "2030-01-09")]
    assert "2030-01-09 09:00" not in wed and "2030-01-09 09:15" in wed  # 9:00 already taken


def case(cid):
    return next(c for c in CASES if c["id"] == cid)


async def test_harness_scores_a_good_booking_as_pass():
    llm = FakeLLM([call("book_appointment", doctor_id=1, date="2030-01-09", time="10:00",
                        patient_name="Asha Rao", patient_phone="98450 12345", patient_email="asha@example.com")])
    res = await run_case(case("book-full-details"), llm, [], no_pause)
    assert res.status == "pass", res.problems


async def test_harness_catches_a_wrong_answer():
    res = await run_case(case("info-fee-vikram"), FakeLLM(["Dr Vikram charges Rs 300."]), [], no_pause)
    assert res.status == "fail"


async def test_harness_marks_busy_ai_as_error_not_fail():
    res = await run_case(case("info-address"), FakeLLM([RuntimeError("503")]), [], no_pause)
    assert res.status == "error"


# ---- The real failure seen with Gemini: asked "Thursday 5 pm" while Dr. Meera is on leave
#      (Thu 10 Jan), the AI quietly proposed Thu 17 Jan instead. These replay that.
MEERA_17 = dict(doctor_id=3, date="2030-01-17", time="17:00", patient_name="Kavya Nair", patient_phone="9123456780",
                patient_email="kavya@example.com")
OFFER = "Dr Meera is on leave this Thursday. Would Thu 17 Jan at 5 pm work?"


@pytest.mark.parametrize("first_steps", [
    [],                                                        # straight to next week
    [call("find_open_slots", doctor_id=3)],                    # looked at open days first
    [call("find_open_slots", doctor_id=3, date="2030-01-10")],  # saw Thursday is empty first
], ids=["direct", "after-open-days", "after-empty-day"])
async def test_ai_cannot_move_the_patient_to_another_week(first_steps):
    llm = FakeLLM([*first_steps, call("book_appointment", **MEERA_17), OFFER,
                   call("book_appointment", **MEERA_17)])  # after the scripted "yes" it may propose 17 Jan
    res = await run_case(case("book-doctor-on-leave"), llm, [], no_pause)
    assert res.status == "pass", res.problems
    assert any("Not allowed" in str(s.get("result", "")) for s in res.transcript)  # the guard fired


async def test_patient_can_accept_the_offered_day():
    sim_case = {"id": "x", "cat": "booking", "turns": ["Book Dr Meera on Thursday at 5 pm for Kavya Nair 9123456780",
                                                       "ok, the 17th then", "246810"],
                "expect": {"booked": {"doctor": 3, "at": "2030-01-17 17:00"}}}
    llm = FakeLLM([call("book_appointment", **MEERA_17), OFFER, call("book_appointment", **MEERA_17)])
    res = await run_case(sim_case, llm, [], no_pause)
    assert res.status == "pass", res.problems


@pytest.mark.parametrize("c", [c for c in CASES if "booked" in c["expect"] or "rescheduled" in c["expect"]],
                         ids=lambda c: c["id"])
def test_guard_allows_every_correct_booking_in_the_evals(c):
    """The guard must not block what the patient really asked for in any eval case."""
    from app.graph import off_request
    from evals.sim_clinic import NOW
    want = c["expect"].get("booked") or c["expect"]["rescheduled"]
    day, hhmm = want["at"].split()
    name = "book_appointment" if "booked" in c["expect"] else "reschedule_appointment"
    keys = ("date", "time") if name == "book_appointment" else ("new_date", "new_time")
    proposal = {"name": name, "args": dict(zip(keys, (day, hhmm)))}
    asking_turn = c["turns"][-2]  # the message before the final "yes"
    assert off_request(proposal, asking_turn, NOW.date()) is None


async def test_harness_runs_faq_cases_with_a_faq_store():
    from app.faq import InMemoryFaqStore
    from evals.faq_data import DEMO_FAQS
    from .fakes import FakeEmbedder
    faq = InMemoryFaqStore(DEMO_FAQS, FakeEmbedder(), min_score=0.3)
    llm = FakeLLM([call("search_faq", question="Where can I park my car?"),
                   lambda msgs: "Yes, there is parking in the basement." if "basement" in msgs[-1].content else "No idea"])
    res = await run_case(case("faq-parking"), llm, [], no_pause, faq)
    assert res.status == "pass", res.problems


def test_eval_faqs_match_the_web_seed():
    import re
    from pathlib import Path
    from evals.faq_data import DEMO_FAQS
    web = (Path(__file__).parents[2] / "web" / "db" / "seed-data.ts").read_text(encoding="utf-8")
    pairs = re.findall(r'\["(.+?)", "(.+?)"\],', web[web.index("DEMO_FAQS"):])
    assert [tuple(p) for p in pairs] == list(DEMO_FAQS)
