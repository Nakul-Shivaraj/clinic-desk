"""FastAPI service. Only the Next.js app calls /chat (shared secret)."""
import re
import secrets
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Header, HTTPException
from langchain_google_genai import ChatGoogleGenerativeAI
from pydantic import BaseModel, Field

from .clinic_api import HttpClinicApi
from .config import load_settings
from .graph import build_graph, chat_turn
from .memory import postgres_checkpointer

settings = load_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    api = HttpClinicApi(settings.clinic_api_url, settings.agent_api_key)
    def gemini(model: str) -> ChatGoogleGenerativeAI:
        # Time limits are enforced in graph.py (per model, and a shared budget)
        return ChatGoogleGenerativeAI(model=model, google_api_key=settings.google_api_key, max_retries=0, timeout=30)

    first, *rest = [gemini(m) for m in settings.gemini_models]
    async with postgres_checkpointer(settings.database_url) as saver:
        app.state.graph = build_graph(first, api, saver, fallback_llms=rest)
        try:
            yield
        finally:
            await api.aclose()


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
    return await chat_turn(app.state.graph, body.thread_id, text)
