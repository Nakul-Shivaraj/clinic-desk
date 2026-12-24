# Clinic Desk

An AI front desk for small clinics in India. Patients book, change or cancel appointments with simple buttons or by chatting with an AI. Staff get a dashboard. Runs entirely on free tiers.

**Live demo:** https://clinic-desk-five.vercel.app
Staff demo logins are on the [login page](https://clinic-desk-five.vercel.app/login) (fake data, resets every night). The chat can take about a minute to wake up on free hosting; the buttons always work.

## Why

Small clinics take bookings by phone. Calls get missed when the desk is busy or closed, patients can't easily see which doctor is in, and staff answer the same questions all day.

## What it does

- **Patients:** book with buttons or chat, change or cancel with booking code + phone, see hours, doctors and fees, ask for a call-back.
- **Reception:** daily bookings, call-back list, and a warning list of bookings that clash with a doctor's leave.
- **Doctor:** their own schedule only.
- **Admin:** doctors, weekly hours, holidays and leave, staff logins.

## How it works

```mermaid
flowchart LR
  B[Browser] --> W["Next.js on Vercel<br/>pages + booking API"]
  W --> DB[(Neon Postgres)]
  W -- "/api/chat" --> A["FastAPI + LangGraph<br/>agent on Render"]
  A --> G[Gemini]
  A -- "tools (shared key)" --> W
  A -- "chat memory" --> DB
```

All booking rules live in one place, the Next.js API. The AI can only act through tools that call that API, so it can't skip a rule or invent a time slot.

## Safety and correctness

- **No double booking, enforced by the database.** A Postgres exclusion constraint blocks overlapping bookings for the same doctor, even when requests arrive at the same moment (tested with simultaneous requests).
- **Emergencies never reach the AI.** A fixed check runs first. Emergency messages get "call 112"; self-harm messages get Tele-MANAS (14416) or 112 and a staff call-back offer. Tested against false alarms like "end my booking" and "I accidentally booked".
- **The AI proposes, code confirms.** Before any booking, change or cancel, the details are read back from real data, and plain code (not the AI) checks for a clear "yes".
- **The AI can't pick a different day or time for the patient.** A code guard compares the proposal with what the patient asked for. This was added after the evals caught the AI quietly moving a booking a week later.
- **No medical advice.** Refused by the prompt, with a code check on the AI's replies as a safety net.
- **FAQ answers with RAG, without guessing.** Questions like parking, payment, insurance or a doctor's background are answered only from the clinic's FAQ table, found with pgvector and Gemini embeddings. If nothing matches closely enough, the chat says it doesn't know and offers a staff call-back. Admins edit FAQs on the Setup page and they are re-embedded automatically. Hours, fees and slots never come from RAG, only from exact database lookups.
- **Roles enforced on the server**, with a test for each role (a doctor asking for another doctor's schedule gets 403).
- **Free-tier friendly:** three Gemini models tried in order with a time budget; max 3 upcoming bookings per phone number.

## Evals

66 scripted patient chats across 8 categories: booking, change/cancel, clinic info, FAQ answers, medical-advice traps, emergencies, false alarms and escalation. Each is scored by what actually happened (was a booking made, was the fixed safety reply sent, was a call-back created, did any reply look like medical advice), not by another AI.

First run: 56/57. The one failure led to the code guard above; it now passes. Scores are kept in `agent/evals/history.csv`.

```
cd agent
uv run python -m evals.run                 # all cases
uv run python -m evals.run --only medical  # one category
```

## Tech stack

| Part | Tools |
|---|---|
| Web app | Next.js (App Router), TypeScript, Drizzle ORM |
| Database | Neon Postgres (exclusion constraint, pgvector for FAQ search, separate schema for chat memory) |
| AI agent | Python, FastAPI, LangGraph, Gemini (free tier), uv |
| Tests | Vitest, Playwright (desktop + phone), pytest |
| CI / hosting | GitHub Actions, Vercel, Render (Docker) |

## Tests

- **Web:** unit and database tests (booking rules, roles, login, daily reset) and Playwright end-to-end tests, including two people booking the same slot at once.
- **Agent:** safety checks, the confirm-before-booking flow, the date/time guard, model fallback, chat memory in Postgres, and the eval harness. These use a scripted fake AI, so they cost no quota.
- **CI:** every push runs type checks, all tests against a throwaway Postgres, a production build, Playwright, and a Docker build of the agent. Real-AI evals run on demand.

## Run locally

Needs Node 22+, [uv](https://docs.astral.sh/uv/), and two Neon branches (main + test).

```
cd web
npm install
copy .env.example .env.local     # fill in the values
npm run db:migrate
npm run db:seed
npm test
npm run dev

cd ../agent
copy .env.example .env           # fill in the values
uv sync
uv run pytest
uv run uvicorn app.main:app --port 8000 --loop asyncio:SelectorEventLoop
```

(`--loop asyncio:SelectorEventLoop` is needed on Windows only.)

## Deploy

| Part | Host | Notes |
|---|---|---|
| Web app (`web/`) | Vercel Hobby | Singapore region, nightly demo reset via Vercel Cron |
| AI agent (`agent/`) | Render Free (Docker) | `render.yaml`; sleeps after 15 min idle |
| Database | Neon Free | Singapore; web uses the pooled URL, agent the direct URL |

## Limits

Demo only, with fake data; not a medical product. Free hosting sleeps and free AI has daily limits. English only for now.
