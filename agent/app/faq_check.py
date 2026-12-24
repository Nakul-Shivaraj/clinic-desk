"""See what the FAQ search finds for a question, with scores (uses your .env).
Run:  uv run python -m app.faq_check "is there parking?"
Helps decide MIN_SCORE in app/faq.py: real matches should score above it, unrelated ones below."""
import asyncio
import sys

from dotenv import load_dotenv
from psycopg_pool import AsyncConnectionPool

from .config import load_settings
from .faq import FaqHit, GeminiEmbedder, PgFaqStore, pick_hits, to_pgvector


async def main(question: str) -> None:
    load_dotenv()
    s = load_settings()
    async with AsyncConnectionPool(s.database_url, min_size=1, max_size=1, kwargs={"autocommit": True, "prepare_threshold": None}) as pool:
        store = PgFaqStore(pool, GeminiEmbedder(s.google_api_key))
        print(f"Embedded {await store.embed_missing()} new FAQ(s).")
        qvec = await store.embedder.embed_query(question)
        async with pool.connection() as conn:
            cur = await conn.execute(
                "select question, 1 - (embedding <=> %s::vector) from public.faqs where active and embedding is not null order by 2 desc limit 5",
                (to_pgvector(qvec),),
            )
            rows = [FaqHit(str(q), "", float(sc)) for q, sc in await cur.fetchall()]
        chosen = {h.question for h in pick_hits(rows, store.min_score, store.top_k)}
        for h in rows:
            print(f"  {'MATCH' if h.question in chosen else '     '} {h.score:.3f}  {h.question}")
        if not chosen:
            print("  (no match: the chat will say it doesn't know and offer a call-back)")


if __name__ == "__main__":
    question = " ".join(sys.argv[1:]) or "Is there parking?"
    if sys.platform == "win32":  # psycopg needs this event loop on Windows
        asyncio.run(main(question), loop_factory=asyncio.SelectorEventLoop)
    else:
        asyncio.run(main(question))
