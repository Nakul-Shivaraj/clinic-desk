"""Chat memory survives a restart (real Postgres). Skipped unless AGENT_TEST_DATABASE_URL is set."""
import os
import uuid

import psycopg
import pytest

from app.graph import build_graph, chat_turn
from app.memory import postgres_checkpointer

from .fakes import CODE, MON, NOW, FakeClinicApi, FakeLLM, call

URL = os.getenv("AGENT_TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(not URL, reason="AGENT_TEST_DATABASE_URL not set")
SCHEMA = "agent_test"


async def test_pending_booking_survives_restart():
    api = FakeClinicApi()
    tid = str(uuid.uuid4())
    book = call("book_appointment", doctor_id=1, date=MON, time="09:15", patient_name="Asha Rao", patient_phone="9845012345", patient_email="asha@example.com")

    async with postgres_checkpointer(URL, SCHEMA) as saver:
        g = build_graph(FakeLLM([book]), api, saver, now=lambda: NOW)
        r = await chat_turn(g, tid, "Book Dr Anita Monday 9:15, Asha Rao 9845012345")
        assert r["kind"] == "code"

    # "Restart": brand-new pool and graph, same thread id
    async with postgres_checkpointer(URL, SCHEMA) as saver:
        g = build_graph(FakeLLM([]), api, saver, now=lambda: NOW)
        r = await chat_turn(g, tid, CODE)
        assert r["kind"] == "result" and api.write_calls == ["book"]

    async with await psycopg.AsyncConnection.connect(URL) as conn:
        cur = await conn.execute(
            "select count(*) from information_schema.tables where table_schema = %s and table_name like 'checkpoint%%'",
            (SCHEMA,),
        )
        assert (await cur.fetchone())[0] >= 2  # tables live in their own schema, not public


async def test_booking_waits_across_turns_in_real_chat_memory():
    """Chat first, propose on the 2nd message, confirm with the code on the 3rd."""
    from .fakes import CODE
    api = FakeClinicApi()
    tid = str(uuid.uuid4())
    book = call("book_appointment", doctor_id=1, date=MON, time="09:15", patient_name="Asha Rao",
                patient_phone="9845012345", patient_email="asha@example.com")
    async with postgres_checkpointer(URL, SCHEMA) as saver:
        g = build_graph(FakeLLM(["Sure, which time?", book]), api, saver, now=lambda: NOW)
        await chat_turn(g, tid, "Can I see Dr Anita on Monday?")
        assert (await chat_turn(g, tid, "9:15, Asha Rao, 9845012345, asha@example.com"))["kind"] == "code"
        r = await chat_turn(g, tid, CODE)
        assert r["kind"] == "result" and api.write_calls == ["book"]
