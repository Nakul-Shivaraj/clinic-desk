"""FAQ search (RAG) for free-text questions: parking, payment, doctor bios...

Never used for hours, fees or open times: those come from exact database lookups.
The FAQ text lives in the `faqs` table (admins edit it on the web Setup page).
Each FAQ gets an embedding (768 numbers from Gemini). When an admin edits an FAQ the
web app clears its embedding, and this module makes a new one the next time it searches.
"""
import logging
import math
import os
from dataclasses import dataclass
from typing import Any, Protocol

from psycopg_pool import AsyncConnectionPool

log = logging.getLogger("clinic.faq")

DIMENSIONS = 768
# Measured with real Gemini embeddings: a true match scored 0.69, while an unrelated
# question ("MRI scanner?") still scored 0.63 against the nearest FAQ, with the next ones
# just behind (0.62). So: a strong score counts, and a slightly lower one counts only if
# it is clearly ahead of the rest.
DEFAULT_MIN_SCORE = 0.66  # strong match
CLEAR_LEAD = 0.05         # ...or within 0.04 below that, but this far ahead of the next FAQ
FLOOR_GAP = 0.04


def min_score_from_env() -> float:
    """FAQ_MIN_SCORE in .env (read when used, so a .env loaded later still counts)."""
    return float(os.getenv("FAQ_MIN_SCORE", DEFAULT_MIN_SCORE))
TOP_K = 3


class Embedder(Protocol):
    async def embed_documents(self, texts: list[str]) -> list[list[float]]: ...
    async def embed_query(self, text: str) -> list[float]: ...


class GeminiEmbedder:
    """Gemini's free embedding model, with separate modes for stored FAQs and questions."""

    def __init__(self, api_key: str, model: str = "gemini-embedding-001"):
        from langchain_google_genai import GoogleGenerativeAIEmbeddings

        self._e = GoogleGenerativeAIEmbeddings(model=model, google_api_key=api_key, output_dimensionality=DIMENSIONS)

    async def embed_documents(self, texts: list[str]) -> list[list[float]]:
        return await self._e.aembed_documents(texts, task_type="RETRIEVAL_DOCUMENT", output_dimensionality=DIMENSIONS)

    async def embed_query(self, text: str) -> list[float]:
        return await self._e.aembed_query(text, task_type="RETRIEVAL_QUERY", output_dimensionality=DIMENSIONS)


def pick_hits(scored: list["FaqHit"], min_score: float, top_k: int = 3) -> list["FaqHit"]:
    """scored: best first. Strong matches, or one clear winner; otherwise nothing."""
    strong = [h for h in scored if h.score >= min_score][:top_k]
    if strong:
        return strong
    if scored and scored[0].score >= min_score - FLOOR_GAP:
        runner_up = scored[1].score if len(scored) > 1 else 0.0
        if scored[0].score - runner_up >= CLEAR_LEAD:
            return [scored[0]]
    return []


@dataclass
class FaqHit:
    question: str
    answer: str
    score: float

    def as_dict(self) -> dict[str, Any]:
        return {"question": self.question, "answer": self.answer, "score": round(self.score, 3)}


class FaqSearch(Protocol):
    async def search(self, question: str) -> list[FaqHit]: ...


def _text(v: Any) -> str:
    return v.decode() if isinstance(v, bytes) else str(v)  # some local Postgres setups return bytes


def faq_text(question: str, answer: str) -> str:
    return f"Question: {question}\nAnswer: {answer}"


def to_pgvector(v: list[float]) -> str:
    return "[" + ",".join(f"{x:.6f}" for x in v) + "]"


class PgFaqStore:
    """FAQs in Postgres with pgvector. Embeds missing ones, then searches by cosine distance."""

    def __init__(self, pool: AsyncConnectionPool, embedder: Embedder, table: str = "public.faqs",
                 min_score: float | None = None, top_k: int = TOP_K):
        self.pool, self.embedder, self.table = pool, embedder, table
        self.min_score = min_score if min_score is not None else min_score_from_env()
        self.top_k = top_k

    async def embed_missing(self) -> int:
        async with self.pool.connection() as conn:
            cur = await conn.execute(
                f"select id, question, answer, updated_at from {self.table} where active and embedding is null order by id"
            )
            rows = await cur.fetchall()
            if not rows:
                return 0
            vectors = await self.embedder.embed_documents([faq_text(_text(q), _text(a)) for _, q, a, _ in rows])
            for (fid, _, _, updated_at), vec in zip(rows, vectors):
                # Only if nobody edited it meanwhile (else the next search re-embeds it).
                await conn.execute(
                    f"update {self.table} set embedding = %s::vector, embedded_at = now() where id = %s and updated_at = %s",
                    (to_pgvector(vec), fid, updated_at),
                )
            log.info("Embedded %d FAQ(s)", len(rows))
            return len(rows)

    async def search(self, question: str) -> list[FaqHit]:
        try:
            await self.embed_missing()
        except Exception:
            log.exception("Could not embed new FAQs; searching the ones already embedded")
        qvec = await self.embedder.embed_query(question)
        async with self.pool.connection() as conn:
            cur = await conn.execute(
                f"""select question, answer, 1 - (embedding <=> %s::vector) as score
                    from {self.table} where active and embedding is not null
                    order by embedding <=> %s::vector limit %s""",
                (to_pgvector(qvec), to_pgvector(qvec), self.top_k + 1),
            )
            rows = await cur.fetchall()
        return pick_hits([FaqHit(_text(q), _text(a), float(s)) for q, a, s in rows], self.min_score, self.top_k)


def cosine(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a)) or 1.0
    nb = math.sqrt(sum(y * y for y in b)) or 1.0
    return dot / (na * nb)


class InMemoryFaqStore:
    """Same search, without a database (evals and tests)."""

    def __init__(self, faqs: list[tuple[str, str]], embedder: Embedder,
                 min_score: float | None = None, top_k: int = TOP_K):
        self.faqs, self.embedder, self.top_k = faqs, embedder, top_k
        self.min_score = min_score if min_score is not None else min_score_from_env()
        self._vectors: list[list[float]] | None = None

    async def search(self, question: str) -> list[FaqHit]:
        if self._vectors is None:
            self._vectors = await self.embedder.embed_documents([faq_text(q, a) for q, a in self.faqs])
        qvec = await self.embedder.embed_query(question)
        scored = sorted(
            (FaqHit(q, a, cosine(qvec, v)) for (q, a), v in zip(self.faqs, self._vectors)),
            key=lambda h: h.score, reverse=True,
        )
        return pick_hits(scored, self.min_score, self.top_k)
