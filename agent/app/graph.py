"""The chat graph.

    START -> gate -+-> (emergency / self-harm) fixed reply -> END
                   +-> (pending + clear yes) execute -> END
                   +-> (pending + clear no) "ok, not done" -> END
                   +-> agent <-> tools -> ask_confirm -> END

The AI (agent node) only proposes. Plain code checks safety, shows the
read-back, and carries out a booking only after a clear "yes".
"""
import asyncio
import logging
import time
from datetime import date, datetime
from typing import Annotated, Any, Callable, Literal, TypedDict

from langchain_core.language_models import BaseChatModel
from langchain_core.messages import AIMessage, AnyMessage, HumanMessage, SystemMessage, ToolMessage
from langgraph.graph import END, START, StateGraph
from langgraph.graph.message import add_messages
from langgraph.types import Command

from .clinic_api import ClinicApi, ClinicApiError
from .confirm import is_clear_no, is_clear_yes
from .dates import dates_asked, times_asked
from .prompts import system_prompt
from .safety import EMERGENCY_REPLY, MEDICAL_REPLY, SELF_HARM_REPLY, check_message, looks_like_medical_advice
from .text_utils import format_code, format_mobile, now_ist, pretty_when
from .tools import TOOLS, WRITE_TOOLS, as_text, run_tool

log = logging.getLogger("clinic.agent")

MAX_TURNS = 25  # per chat, to protect the free AI quota
MAX_TOOL_ROUNDS = 6  # per message, stops loops
# The web app waits 58 s for a reply. The whole turn (every AI call and tool call)
# must finish well inside that, so the patient always gets an answer, never a timeout.
TURN_BUDGET_S = 48
PER_MODEL_TIMEOUT_S = 25
TOOL_TIMEOUT_S = 12
SLOW_REPLY = (
    "Sorry, that is taking longer than usual. Please send your message again, "
    "or use the buttons to book."
)

BUSY_REPLY = (
    "Sorry, the chat assistant is busy right now. Please use the buttons to book, "
    "or ask the clinic to call you back."
)
LIMIT_REPLY = "This chat is getting long. Please start a new chat, or use the buttons to book."
NOT_DONE_REPLY = "Okay, I haven't changed anything. What would you like to do instead?"

ReplyKind = Literal["ai", "safety", "confirm", "result", "limit", "error"]


class ChatState(TypedDict, total=False):
    messages: Annotated[list[AnyMessage], add_messages]
    pending: dict[str, Any] | None  # action waiting for "yes"
    turns: int
    tool_rounds: int
    change_failed: bool  # a book/reschedule/cancel failed during this message
    deadline: float  # wall-clock time this message must be answered by
    reply_kind: ReplyKind


def read_back(p: dict[str, Any]) -> str:
    if p["type"] == "book":
        return (
            "Please check these details:\n"
            f"Doctor: {p['doctor_name']} ({p['specialty']})\n"
            f"When: {pretty_when(p['starts_at'])}\n"
            f"Fee: ₹{p['fee']}, paid at the clinic\n"
            f"Name: {p['patient_name']}\n"
            f"Phone: {format_mobile(p['patient_phone'])}\n\n"
            "Shall I book it? Please reply yes or no."
        )
    if p["type"] == "reschedule":
        return (
            f"Move your appointment with {p['doctor_name']}\n"
            f"from {pretty_when(p['starts_at'])}\n"
            f"to {pretty_when(p['new_starts_at'])}?\n\n"
            "Please reply yes or no."
        )
    return (
        f"Cancel your appointment with {p['doctor_name']} on {pretty_when(p['starts_at'])}?\n\n"
        "Please reply yes or no."
    )


async def execute(p: dict[str, Any], api: ClinicApi) -> str:
    try:
        if p["type"] == "book":
            b = await api.book(p["doctor_id"], p["starts_at"], p["patient_name"], p["patient_phone"])
            return (
                f"Booked! Your booking code is {format_code(b['bookingCode'])}.\n"
                f"{b['doctorName']}, {pretty_when(b['startsAt'])}.\n"
                "Please save the code. You need it and your phone number to change or cancel."
            )
        if p["type"] == "reschedule":
            b = await api.reschedule(p["code"], p["phone"], p["new_starts_at"])
            return (
                f"Done. Your appointment with {b['doctorName']} is now on {pretty_when(b['startsAt'])}. "
                f"Your booking code stays {format_code(b['bookingCode'])}."
            )
        b = await api.cancel(p["code"], p["phone"])
        return f"Done. Your appointment on {pretty_when(b['startsAt'])} is cancelled."
    except ClinicApiError as e:
        if e.code == "slot_unavailable":
            return "Sorry, that time was just taken. Would you like to pick another time?"
        return f"Sorry, that didn't work: {e.message}"


def off_request(call: dict[str, Any], patient_text: str, today: date) -> str | None:
    """If a proposed booking/move is NOT the day or time the patient just asked for, say why.
    Code, not the AI, makes sure the AI never picks a different day or time for the patient."""
    args = call.get("args") or {}
    if call["name"] == "book_appointment":
        d, t = args.get("date"), args.get("time")
    elif call["name"] == "reschedule_appointment":
        d, t = args.get("new_date"), args.get("new_time")
    else:
        return None
    try:
        proposed = date.fromisoformat(str(d))
    except ValueError:
        return None  # bad format: the tool itself reports that
    days, times = dates_asked(patient_text, today), times_asked(patient_text)
    wrong_day = days is not None and proposed not in days
    wrong_time = times is not None and str(t) not in times
    if not (wrong_day or wrong_time):
        return None
    asked = ", ".join(x.strftime("%a %d %b") for x in sorted(days)) if wrong_day else ", ".join(sorted(times or []))
    return (
        f"Not allowed: the patient asked for {asked}, but you proposed {proposed.strftime('%a %d %b')} at {t}. "
        "Don't choose for them. Tell them what they asked for is not available, list the open options, "
        "and wait for them to choose."
    )


def build_graph(
    llm: BaseChatModel,
    api: ClinicApi,
    checkpointer: Any = None,
    now: Callable[[], datetime] = now_ist,
    fallback_llms: list[BaseChatModel] | None = None,
    turn_budget_s: float = TURN_BUDGET_S,
    faq: Any = None,  # FaqSearch: answers free-text clinic questions (RAG)
):
    # Free models are sometimes busy (503), slow (504) or hit daily caps (429): try the next one.
    models = [m.bind_tools(TOOLS) for m in [llm, *(fallback_llms or [])]]

    async def gate(state: ChatState) -> Command:
        text = state["messages"][-1].content if state.get("messages") else ""
        text = text if isinstance(text, str) else str(text)
        turns = state.get("turns", 0) + 1
        base: dict[str, Any] = {"turns": turns, "tool_rounds": 0, "change_failed": False,
                                "deadline": time.time() + turn_budget_s}

        hit = check_message(text)  # fixed check BEFORE the AI sees anything
        if hit:
            reply = SELF_HARM_REPLY if hit == "self_harm" else EMERGENCY_REPLY
            return Command(goto=END, update={**base, "pending": None, "reply_kind": "safety",
                                             "messages": [AIMessage(reply)]})
        if turns > MAX_TURNS:
            return Command(goto=END, update={**base, "reply_kind": "limit", "messages": [AIMessage(LIMIT_REPLY)]})

        pending = state.get("pending")
        if pending:
            if is_clear_yes(text):
                return Command(goto="execute", update=base)
            if is_clear_no(text):
                return Command(goto=END, update={**base, "pending": None, "reply_kind": "ai",
                                                 "messages": [AIMessage(NOT_DONE_REPLY)]})
            base["pending"] = None  # anything else is NOT a yes: drop it and let the AI handle the message
        return Command(goto="agent", update=base)

    async def execute_node(state: ChatState) -> dict:
        reply = await execute(state["pending"], api)
        return {"pending": None, "reply_kind": "result", "messages": [AIMessage(reply)]}

    async def agent(state: ChatState) -> Command:
        if state.get("tool_rounds", 0) >= MAX_TOOL_ROUNDS:
            log.warning("Stopped after %s tool rounds", MAX_TOOL_ROUNDS)
            return Command(goto=END, update={"reply_kind": "error", "messages": [AIMessage(BUSY_REPLY)]})
        prompt = [SystemMessage(system_prompt(now())), *state["messages"]]
        deadline = state.get("deadline") or time.time() + turn_budget_s
        msg = None
        tried = 0
        for i, model in enumerate(models):
            left = deadline - time.time()
            if left < 2:
                break
            tried += 1
            try:
                msg = await asyncio.wait_for(model.ainvoke(prompt), timeout=min(PER_MODEL_TIMEOUT_S, left - 1))
                break
            except Exception as e:  # busy, slow, quota, network: try the next model, never crash the chat
                log.warning("AI model %d failed: %s", i + 1, (str(e) or type(e).__name__)[:200])
        if msg is None:
            # Out of time (or every model failed): answer anyway, before the web app gives up.
            reply = BUSY_REPLY if tried == len(models) else SLOW_REPLY
            log.warning("No AI reply in time (tried %d of %d models)", tried, len(models))
            return Command(goto=END, update={"reply_kind": "error", "messages": [AIMessage(reply)]})

        if msg.tool_calls:
            return Command(goto="tools", update={"messages": [msg]})
        if looks_like_medical_advice(msg.text):  # safety net on the AI's own words
            msg = AIMessage(MEDICAL_REPLY, id=msg.id)
        return Command(goto=END, update={"reply_kind": "ai", "messages": [msg]})

    async def tools(state: ChatState) -> Command:
        last = state["messages"][-1]
        out: list[ToolMessage] = []
        pending = None
        failed = state.get("change_failed", False)
        patient_text = next((m.content for m in reversed(state["messages"]) if isinstance(m, HumanMessage)), "")
        patient_text = patient_text if isinstance(patient_text, str) else str(patient_text)
        today = now().date()
        for call in last.tool_calls:
            is_write = call["name"] in WRITE_TOOLS
            if is_write and pending is not None:
                result = {"ok": False, "error": "Only one change at a time."}
            elif is_write and failed:
                # The AI may not pick another time on the patient's behalf: they must choose first.
                result = {"ok": False, "error": "Not allowed yet. Tell the patient what is open and wait for them to choose."}
            elif is_write and (why := off_request(call, patient_text, today)):
                result = {"ok": False, "error": why}
                failed = True
            else:
                left = (state.get("deadline") or time.time() + turn_budget_s) - time.time()
                try:
                    result, p = await asyncio.wait_for(
                        run_tool(call["name"], call.get("args") or {}, api, faq),
                        timeout=max(1.0, min(TOOL_TIMEOUT_S, left - 2)),
                    )
                except asyncio.TimeoutError:
                    log.warning("Tool %s timed out", call["name"])
                    result, p = {"ok": False, "error": "The clinic system is slow right now. Ask the patient to try again."}, None
                pending = pending or p
                failed = failed or (is_write and not result.get("ok"))
            out.append(ToolMessage(as_text(result), tool_call_id=call["id"], name=call["name"]))
        update = {"messages": out, "tool_rounds": state.get("tool_rounds", 0) + 1, "change_failed": failed}
        if pending:
            return Command(goto="ask_confirm", update={**update, "pending": pending})
        return Command(goto="agent", update=update)

    async def ask_confirm(state: ChatState) -> dict:
        return {"reply_kind": "confirm", "messages": [AIMessage(read_back(state["pending"]))]}

    g = StateGraph(ChatState)
    g.add_node("gate", gate, destinations=("agent", "execute", END))
    g.add_node("agent", agent, destinations=("tools", END))
    g.add_node("tools", tools, destinations=("agent", "ask_confirm"))
    g.add_node("execute", execute_node)
    g.add_node("ask_confirm", ask_confirm)
    g.add_edge(START, "gate")
    g.add_edge("execute", END)
    g.add_edge("ask_confirm", END)
    return g.compile(checkpointer=checkpointer)


async def chat_turn(graph, thread_id: str, text: str) -> dict[str, Any]:
    """Runs one user message through the graph and returns what to show."""
    state = await graph.ainvoke(
        {"messages": [HumanMessage(text)]},
        config={"configurable": {"thread_id": thread_id}},
    )
    last = state["messages"][-1]
    kind = state.get("reply_kind", "ai")
    return {
        "reply": last.text if hasattr(last, "text") else str(last.content),
        "kind": kind,
        "quick_replies": ["Yes", "No"] if kind == "confirm" else [],
    }
