import { isAgentRequest } from "@/lib/agent-auth";
import { readJson, route } from "@/lib/api";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { codeAndPhone } from "@/lib/public-schemas";
import { findBookingByCodeAndPhone, publicBookingView } from "@/lib/services/booking";

// Public: POST so the phone number isn't in the URL or server logs.
export const POST = route(async (req) => {
  // Limits guessing booking codes: 20 look-ups or changes per hour from one address.
  if (!isAgentRequest(req)) await rateLimit([{ key: `manage:ip:${clientIp(req)}`, max: 20, windowSeconds: 3600 }]);
  const { code, phone } = await readJson(req, codeAndPhone);
  const appt = await findBookingByCodeAndPhone(code, phone);
  return publicBookingView(appt.id);
});
