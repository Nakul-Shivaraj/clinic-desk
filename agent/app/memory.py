"""Chat memory in Postgres (Neon), in its own schema so it never mixes with clinic tables."""
from contextlib import asynccontextmanager

import psycopg
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from psycopg_pool import AsyncConnectionPool

SCHEMA = "agent"


@asynccontextmanager
async def postgres_checkpointer(url: str, schema: str = SCHEMA):
    async with await psycopg.AsyncConnection.connect(url, autocommit=True) as conn:
        await conn.execute(f'CREATE SCHEMA IF NOT EXISTS "{schema}"')
    pool = AsyncConnectionPool(
        url,
        min_size=1,
        max_size=5,
        open=False,
        kwargs={"autocommit": True, "prepare_threshold": None, "options": f"-c search_path={schema}"},
    )
    await pool.open()
    try:
        saver = AsyncPostgresSaver(pool)
        await saver.setup()  # creates the checkpoint tables the first time
        yield saver
    finally:
        await pool.close()
