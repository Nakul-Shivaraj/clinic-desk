"""Builds the Gemini models, in the order they should be tried."""
from langchain_google_genai import ChatGoogleGenerativeAI


def make_models(api_key: str, model_names: list[str]) -> list[ChatGoogleGenerativeAI]:
    # Time limits are enforced in graph.py (per model, and a shared budget)
    return [
        ChatGoogleGenerativeAI(model=m, google_api_key=api_key, max_retries=0, timeout=30) for m in model_names
    ]
