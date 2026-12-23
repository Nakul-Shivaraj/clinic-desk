# Clinic Desk

A free web front desk for small clinics: booking by buttons or AI chat, plus a staff dashboard.
Demo only: all data is fake. No medical advice, ever.

- `web/` Next.js + TypeScript app, Neon Postgres (Drizzle ORM). Holds ALL booking rules.
- `agent/` FastAPI + LangGraph AI chat (Gemini). It only acts through the web API's booking routes.

## Run locally

```
cd web
npm install
copy .env.example .env.local        # macOS/Linux: cp .env.example .env.local
# fill in DATABASE_URL and TEST_DATABASE_URL from Neon
npm run db:migrate
npm run db:seed
npm test                             # unit + database tests
npx playwright install chromium      # once
npm run test:e2e                     # browser tests (stop npm run dev first)
npm run dev                          # http://localhost:3000
```

Patients: `/` (clinic info), `/book`, `/manage` (change or cancel), `/callback`. Staff: `/login`.

CI (GitHub Actions) runs type check, unit and database tests, build, and Playwright on every push, using a throwaway Postgres.

Demo logins: admin@, reception@, anita@, vikram@, meera@sunrise.test, password from SEED_PASSWORD.

## Key rules and where they live

- No double booking: Postgres exclusion constraint, `web/db/migrations/0001_no_double_booking.sql`
- Slots (hours, leave, holidays, 30-day window, no past slots): `web/lib/slots.ts`
- Booking, reschedule, cancel (code + phone): `web/lib/services/booking.ts`
- Max 3 upcoming bookings per phone (patients only): `web/lib/services/booking.ts`
- Role checks: inside each service in `web/lib/services/`, tested in `web/tests/db/roles.test.ts` and `web/e2e/roles.spec.ts`

## AI chat (agent/)

How a message flows: browser → `web /api/chat` → `agent /chat` → LangGraph:

1. **Safety gate (fixed code, before the AI):** emergency → "call 112"; self-harm → Tele-MANAS 14416 or 112, plus a staff call-back offer.
2. **AI (Gemini)** answers using tools that call the web API. It can't invent slots.
3. **Book / change / cancel:** the AI only proposes. Code shows the details and acts only after a clear "yes".
4. **Medical advice:** refused by the prompt, with a code check on the AI's replies as a safety net.

Chat memory is saved in Postgres, in its own `agent` schema. If the main Gemini model is busy or out of free quota, a second model is tried automatically.

Run it locally:

```
cd agent
copy .env.example .env      # fill in GOOGLE_API_KEY, AGENT_DATABASE_URL (Neon direct URL), AGENT_API_KEY
uv sync
uv run pytest
uv run uvicorn app.main:app --port 8000 --loop asyncio:SelectorEventLoop
```

In `web/.env.local` set `AGENT_URL="http://localhost:8000"` and the same `AGENT_API_KEY`, then restart the web app and open `/chat`.

## Evals (agent/evals)

57 fake patient chats run through the real AI and scored by what actually happened
(booking made? fixed safety reply sent? call-back created? any medical advice?).
Categories: booking, change, info, medical traps, safety, false alarms, escalation.
They use a pretend clinic in memory, so no database is touched.

```
cd agent
uv run python -m evals.run                    # all cases, about 10 minutes
uv run python -m evals.run --only medical     # one category
uv run python -m evals.run --case book-full-details
```

Each run prints a score table, saves full chats to `evals/results/` and adds a line to
`evals/history.csv` (commit that file to track progress). On GitHub: Actions, then
"Evals (real Gemini)", then "Run workflow" (needs a `GOOGLE_API_KEY` repository secret).
The harness itself is tested on every push without calling Gemini.

## Deploy (all free)

| Part | Host | Notes |
|---|---|---|
| Web app (`web/`) | Vercel Hobby | Region `sin1` (Singapore), daily demo reset via Vercel Cron (`web/vercel.json`) |
| AI agent (`agent/`) | Render Free (Docker) | `render.yaml`; sleeps after 15 min idle, ~1 min to wake |
| Database | Neon Free | Singapore; web uses the pooled URL, agent the direct URL |

Vercel env vars: `DATABASE_URL`, `AGENT_URL`, `AGENT_API_KEY`, `SEED_PASSWORD`, `DEMO_MODE=true`, `CRON_SECRET`.
Render env vars: `GOOGLE_API_KEY`, `AGENT_DATABASE_URL`, `AGENT_API_KEY`, `CLINIC_API_URL`, `GEMINI_MODELS`.
