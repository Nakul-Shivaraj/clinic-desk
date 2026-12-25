"""FastAPI service. Only the Next.js app calls /chat (shared secret)."""
import asyncio
import logging
import re
import secrets
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from .clinic_api import HttpClinicApi
from .config import load_settings
from psycopg_pool import AsyncConnectionPool

from .faq import GeminiEmbedder, PgFaqStore
from .graph import build_graph, chat_turn
from .llm import make_models
from .memory import postgres_checkpointer
from .monitoring import init_sentry
from .router import IntentRouter

settings = load_settings()
init_sentry()  # error tracking, only if SENTRY_DSN is set


@asynccontextmanager
async def lifespan(app: FastAPI):
    api = HttpClinicApi(settings.clinic_api_url, settings.agent_api_key)
    first, *rest = make_models(settings.google_api_key, settings.gemini_models)
    # FAQ search reads the clinic's faqs table (public schema), so it has its own small pool.
    faq_pool = AsyncConnectionPool(
        settings.database_url, min_size=1, max_size=3, open=False,
        kwargs={"autocommit": True, "prepare_threshold": None},
    )
    await faq_pool.open()
    faq = PgFaqStore(faq_pool, GeminiEmbedder(settings.google_api_key))

    async def warm_up() -> None:  # embed any new FAQs now, so the first question is quick
        try:
            await faq.embed_missing()
        except Exception:
            logging.getLogger("clinic.faq").exception("FAQ warm-up failed; will retry on the next search")

    warm = asyncio.create_task(warm_up())
    async with postgres_checkpointer(settings.database_url) as saver:
        # Counts for the staff analytics page: who answered each message. No message text is stored.
        async with faq_pool.connection() as conn:
            await conn.execute("""create table if not exists agent.chat_turns (
                id bigserial primary key, created_at timestamptz not null default now(),
                source text not null, kind text not null)""")
        app.state.stats_pool = faq_pool
        router = IntentRouter()  # trains in about a second
        app.state.graph = build_graph(first, api, saver, fallback_llms=rest, faq=faq, router=router)
        try:
            yield
        finally:
            warm.cancel()
            await api.aclose()
            await faq_pool.close()


app = FastAPI(title="Clinic Desk agent", lifespan=lifespan)


def require_key(x_agent_key: str = Header(default="")) -> None:
    if not secrets.compare_digest(x_agent_key, settings.agent_api_key):
        raise HTTPException(status_code=401, detail="Unauthorized")


class ChatIn(BaseModel):
    thread_id: str = Field(pattern=r"^[0-9a-fA-F-]{36}$")
    message: str = Field(min_length=1, max_length=600)


@app.get("/health")
async def health():
    return {"ok": True}


@app.post("/chat", dependencies=[Depends(require_key)])
async def chat(body: ChatIn):
    text = re.sub(r"\s+", " ", body.message).strip()
    result = await chat_turn(app.state.graph, body.thread_id, text)
    try:  # best effort: analytics must never break the chat
        async with app.state.stats_pool.connection() as conn:
            await conn.execute("insert into agent.chat_turns (source, kind) values (%s, %s)",
                               (result.get("source", "ai"), result.get("kind", "ai")))
    except Exception:
        logging.getLogger("clinic.stats").warning("Could not record chat stats", exc_info=True)
    return result
