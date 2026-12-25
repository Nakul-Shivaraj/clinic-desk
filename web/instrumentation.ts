// Sentry error tracking on the server (free plan). Off unless SENTRY_DSN is set.
// Privacy: no IPs, cookies, request bodies or user info are sent (patient data stays here).
import * as Sentry from "@sentry/nextjs";
import { scrubEvent } from "@/lib/sentry-scrub";

export async function register() {
  if (!process.env.SENTRY_DSN) return;
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.VERCEL_ENV ?? "development",
    dataCollection: {
      // Patient data stays here: no user info, cookies, headers, bodies or query strings.
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
    },
    tracesSampleRate: 0, // errors only, to stay well inside the free plan
    beforeSend: scrubEvent,
  });
}

export const onRequestError = Sentry.captureRequestError;
