"""FAQ search (RAG) without Gemini: a fake word-overlap embedder."""
import os
import uuid

import pytest
from langgraph.checkpoint.memory import InMemorySaver

from app.faq import InMemoryFaqStore, PgFaqStore
from app.graph import build_graph, chat_turn

from .fakes import NOW, FakeClinicApi, FakeEmbedder, FakeLLM, call

FAQS = [
    ("Is there parking at the clinic?", "Yes. Two-wheelers park free in front; 6 car spots in the basement."),
    ("How can I pay?", "UPI, cash, or debit or credit card at reception."),
    ("Tell me about Dr. Meera Iyer", "Dr. Meera Iyer is our dermatologist with 8 years of experience."),
]


def store(min_score=0.3):
    return InMemoryFaqStore(FAQS, FakeEmbedder(), min_score=min_score)


async def test_finds_the_right_faq():
    hits = await store().search("where do I park my car?")
    assert hits and hits[0].question == "Is there parking at the clinic?"


async def test_unrelated_question_finds_nothing():
    assert await store().search("Do you have an MRI scanner?") == []


async def test_documents_are_embedded_once():
    s = store()
    await s.search("parking?")
    await s.search("pay by UPI?")
    assert s.embedder.calls == 3  # 1 batch of documents + 2 queries


async def test_ai_answers_from_the_faq_tool_result():
    llm = FakeLLM([
        call("search_faq", question="Is there parking?"),
        lambda msgs: "Yes: " + ("basement" if "basement" in msgs[-1].content else "??"),
    ])
    graph = build_graph(llm, FakeClinicApi(), InMemorySaver(), now=lambda: NOW, faq=store())
    r = await chat_turn(graph, str(uuid.uuid4()), "Is there parking?")
    assert r["reply"] == "Yes: basement"


async def test_no_match_tells_the_ai_not_to_guess():
    llm = FakeLLM([
        call("search_faq", question="MRI scanner?"),
        lambda msgs: msgs[-1].content,
    ])
    graph = build_graph(llm, FakeClinicApi(), InMemorySaver(), now=lambda: NOW, faq=store())
    r = await chat_turn(graph, str(uuid.uuid4()), "Do you have an MRI scanner?")
    assert '"matches": []' in r["reply"] and "Do not guess" in r["reply"]


URL = os.getenv("AGENT_TEST_DATABASE_URL")


@pytest.mark.skipif(not URL, reason="AGENT_TEST_DATABASE_URL not set")
async def test_pgvector_store_embeds_missing_and_searches():
    from psycopg_pool import AsyncConnectionPool

    async with AsyncConnectionPool(URL, min_size=1, max_size=2, kwargs={"autocommit": True, "prepare_threshold": None}) as pool:
        async with pool.connection() as conn:
            await conn.execute("create extension if not exists vector")
            await conn.execute("create schema if not exists faq_test")
            await conn.execute("drop table if exists faq_test.faqs")
            await conn.execute("""create table faq_test.faqs (id serial primary key, question text not null, answer text not null,
                active boolean not null default true, updated_at timestamptz not null default now(),
                embedding vector(768), embedded_at timestamptz)""")
            for q, a in FAQS:
                await conn.execute("insert into faq_test.faqs (question, answer) values (%s, %s)", (q, a))
            await conn.execute("insert into faq_test.faqs (question, answer, active) values ('Hidden parking note', 'Old parking info', false)")

        s = PgFaqStore(pool, FakeEmbedder(), table="faq_test.faqs", min_score=0.3)
        hits = await s.search("where do I park?")
        assert hits[0].question == "Is there parking at the clinic?"
        assert all(h.question != "Hidden parking note" for h in hits)  # inactive FAQs are never used
        assert await s.embed_missing() == 0  # all active ones embedded already

        # An admin edit clears the embedding (web app does this); the next search re-embeds it.
        async with pool.connection() as conn:
            await conn.execute("update faq_test.faqs set answer = 'UPI only', embedding = null, updated_at = now() where question = 'How can I pay?'")
        hits = await s.search("can I pay with UPI?")
        assert hits[0].answer == "UPI only"


def hits(*scores):
    from app.faq import FaqHit
    return [FaqHit(f"faq{i}", "", s) for i, s in enumerate(scores)]


def test_threshold_with_real_gemini_scores():
    from app.faq import pick_hits
    # Measured: "Where can I park my car?"
    assert [h.question for h in pick_hits(hits(0.689, 0.602, 0.592, 0.588), 0.66)] == ["faq0"]
    # Measured: "Do you have an MRI scanner?" -> nothing, though the top score was 0.627
    assert pick_hits(hits(0.627, 0.617, 0.617, 0.616), 0.66) == []
    # A slightly weaker but clear winner still counts
    assert [h.question for h in pick_hits(hits(0.64, 0.58, 0.57), 0.66)] == ["faq0"]
    # Two strong matches (e.g. a question about Dr. Meera's languages) both come back
    assert len(pick_hits(hits(0.71, 0.69, 0.60), 0.66)) == 2
