"""Quick check: which Gemini models answer right now, and how fast?
Run:  uv run python -m app.check_models"""
import asyncio
import os
import time

from dotenv import load_dotenv
from langchain_google_genai import ChatGoogleGenerativeAI

from .config import DEFAULT_MODELS


async def check(model: str, key: str) -> None:
    llm = ChatGoogleGenerativeAI(model=model, google_api_key=key, max_retries=0, timeout=30)
    start = time.monotonic()
    try:
        await asyncio.wait_for(llm.ainvoke("Reply with just: OK"), timeout=30)
        print(f"  OK    {model:<28} {time.monotonic() - start:5.1f}s")
    except Exception as e:
        print(f"  FAIL  {model:<28} {time.monotonic() - start:5.1f}s  {(str(e) or type(e).__name__)[:90]}")


async def main() -> None:
    load_dotenv()
    key = os.environ["GOOGLE_API_KEY"]
    models = [m.strip() for m in os.getenv("GEMINI_MODELS", DEFAULT_MODELS).split(",") if m.strip()]
    print("Checking models (fastest working one should go first in GEMINI_MODELS):")
    for m in models:
        await check(m, key)


if __name__ == "__main__":
    asyncio.run(main())
