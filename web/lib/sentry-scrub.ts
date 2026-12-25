// Removes anything that could hold patient data before an error leaves the app.
import type { ErrorEvent } from "@sentry/nextjs";

const PHONE = /\b[6-9]\d{4}\s?\d{5}\b/g;
const EMAIL = /[^\s@"']+@[^\s@"']+\.[a-z]{2,}/gi;

export function scrubText(s: string): string {
  return s.replace(PHONE, "[phone]").replace(EMAIL, "[email]");
}

export function scrubEvent(event: ErrorEvent): ErrorEvent {
  delete event.user;
  if (event.request) {
    delete event.request.data;
    delete event.request.cookies;
    delete event.request.query_string;
    if (event.request.headers) event.request.headers = { "user-agent": event.request.headers["user-agent"] ?? "" };
  }
  if (event.message) event.message = scrubText(event.message);
  for (const ex of event.exception?.values ?? []) if (ex.value) ex.value = scrubText(ex.value);
  event.breadcrumbs = event.breadcrumbs?.map((b) => ({ ...b, message: b.message ? scrubText(b.message) : b.message, data: undefined }));
  return event;
}
