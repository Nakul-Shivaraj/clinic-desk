import { describe, expect, it } from "vitest";
import type { ErrorEvent } from "@sentry/nextjs";
import { scrubEvent, scrubText } from "@/lib/sentry-scrub";

describe("Sentry scrubbing", () => {
  it("hides phone numbers and emails in messages", () => {
    expect(scrubText("Booking for 98450 12345 / asha@example.com failed")).toBe("Booking for [phone] / [email] failed");
  });
  it("drops user, cookies, bodies and most headers", () => {
    const e = scrubEvent({
      type: undefined,
      user: { ip_address: "1.2.3.4" },
      request: { data: '{"patientPhone":"9845012345"}', cookies: { clinic_session: "x" }, headers: { cookie: "x", "user-agent": "UA" } },
      exception: { values: [{ value: "bad phone 9845012345" }] },
    } as ErrorEvent);
    expect(e.user).toBeUndefined();
    expect(e.request?.data).toBeUndefined();
    expect(e.request?.cookies).toBeUndefined();
    expect(e.request?.headers).toEqual({ "user-agent": "UA" });
    expect(e.exception?.values?.[0].value).toBe("bad phone [phone]");
  });
});
