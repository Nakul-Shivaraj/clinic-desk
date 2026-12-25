# Clinic Desk

An AI front desk for small clinics in India. Patients book, change or cancel appointments with simple buttons or by chatting with an AI. Staff get a dashboard. Runs entirely on free tiers.

<p><img src="docs/demo.gif" alt="30-second tour: home page, guided booking with an emailed code, the booked slip, the chat pop-up answering a question, the reception dashboard and analytics" width="880"></p>

**Live demo:** https://clinic-desk-five.vercel.app
Staff demo logins are on the [login page](https://clinic-desk-five.vercel.app/login) (fake data, resets every night). The chat can take about a minute to wake up on free hosting; the buttons always work.

<p>
  <img src="docs/screenshots/home.png" alt="Home page with the next free times board and the Book an appointment button" width="820">
</p>
<p>
  <img src="docs/screenshots/booking-phone.png" alt="Booking on a phone: picking a time, then the booked slip with a BOOKED stamp" width="560">
  <img src="docs/screenshots/chat-phone.png" alt="Chat booking confirmed by typing the code sent by email" width="270">
</p>
<p>
  <img src="docs/screenshots/reception.png" alt="Reception dashboard with patients to call, the day's bookings and phone messages" width="820">
</p>

## Why

Small clinics take bookings by phone. Calls get missed when the desk is busy or closed, patients can't easily see which doctor is in, and staff answer the same questions all day.

## What it does

- **Patients:** book with buttons (with a first-time guided tour), chat or voice (speak, check the words, then send; replies can be read aloud), or the chat pop-up on any page. Confirm with a code sent to their email, get a confirmation and a reminder the evening before, change or cancel with booking code + phone, read the FAQ page, ask for a call-back.
- **Reception:** daily bookings, booking for phone calls and walk-ins, call-backs sorted by an ML model (questions for the doctor and complaints first), and a warning list of bookings that clash with a doctor's leave.
- **Analytics** (admin and reception): bookings per day by channel, cancellations, the week ahead per doctor, call-backs by topic, and how many chat messages were answered without the AI.
- **Doctor:** their own schedule only.
- **Admin:** doctors, weekly hours, holidays and leave, FAQ answers, staff logins.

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
- **ML intent router saves the free AI quota.** A small scikit-learn model (TF-IDF + logistic regression) answers simple questions (hours, doctors and fees, address, FAQs, greetings) straight from exact clinic data, without calling Gemini. It only acts when confident, never on medical, booking or detail messages, and runs after the safety check. On held-out examples it picks the right answer about 95% of the time it acts (`uv run python -m app.router_eval`).
- **Call-back sorting model, trained in Python, served in TypeScript.** A scikit-learn model (word and character TF-IDF + logistic regression) sorts call-back requests into 7 topics. Its weights are exported to JSON and the web app runs the same maths itself, so sorting works even while the AI server sleeps; a test checks the TypeScript probabilities match Python's to 4 decimals (`uv run python -m app.callback_model`).
- **Email verification.** Patients confirm a new booking with a 6-digit code sent to their email (valid 10 minutes, 5 tries, stored only as a salted hash), so nobody can book with an email that isn't theirs.
- **Rate limits** on login, codes, booking, booking look-ups, call-backs and chat, counted in Postgres. They stop password guessing, booking-code guessing and bots burning the free AI quota.
- **Privacy-safe error tracking.** Sentry on the web app and the agent, with phone numbers, emails, cookies, request bodies and local variables stripped before anything leaves.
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
| AI agent | Python, FastAPI, LangGraph, Gemini (free tier), scikit-learn intent router, uv |
| Voice | Browser speech recognition (Indian English) and speech synthesis, no server cost |
| Tests | Vitest, Playwright (desktop + phone), pytest |
| Email | Brevo (free plan): codes, confirmations, reminders by daily Vercel Cron |
| Monitoring | Sentry (free plan), with personal data scrubbed |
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
