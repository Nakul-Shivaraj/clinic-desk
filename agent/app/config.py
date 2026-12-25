"""Settings from environment variables (agent/.env when running locally)."""
import os
from dataclasses import dataclass

from dotenv import load_dotenv


# Free-tier text models (Dec 2026). Order = which to try first: Flash-Lite has by far the
# biggest free quota (about 500 calls/day, 15/min); the others allow about 20/day, 5/min each.
DEFAULT_MODELS = "gemini-3.5-flash-lite,gemini-helium,gemini-3.8-flash,gemini-4-hydrogen,gemini-3.6-flash"


@dataclass(frozen=True)
class Settings:
    google_api_key: str
    gemini_models: list[str]  # tried in order when one is busy (503), slow (504) or out of quota (429)
    database_url: str  # Neon DIRECT connection (not the -pooler one)
    clinic_api_url: str  # the Next.js app, e.g. http://localhost:3005
    agent_api_key: str  # shared secret between Next.js and this service


def load_settings() -> Settings:
    load_dotenv()
    missing = [k for k in ("GOOGLE_API_KEY", "AGENT_DATABASE_URL", "CLINIC_API_URL", "AGENT_API_KEY") if not os.getenv(k)]
    if missing:
        raise RuntimeError(f"Missing environment variables: {', '.join(missing)}")
    return Settings(
        google_api_key=os.environ["GOOGLE_API_KEY"],
        gemini_models=[m.strip() for m in os.getenv("GEMINI_MODELS", DEFAULT_MODELS).split(",") if m.strip()],
        database_url=os.environ["AGENT_DATABASE_URL"],
        clinic_api_url=os.environ["CLINIC_API_URL"].rstrip("/"),
        agent_api_key=os.environ["AGENT_API_KEY"],
    )
