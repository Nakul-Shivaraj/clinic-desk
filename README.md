# Clinic Desk

A free web front desk for small clinics: booking by buttons or AI chat, plus a staff dashboard.
Demo only: all data is fake. No medical advice, ever.

- `web/` Next.js + TypeScript app, Neon Postgres (Drizzle ORM). Holds ALL booking rules.
- `agent/` FastAPI + LangGraph AI service (Step 3).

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
