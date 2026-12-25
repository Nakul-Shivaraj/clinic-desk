import { isAgentRequest } from "@/lib/agent-auth";
import { readJson, route } from "@/lib/api";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { codeAndPhone, instantSchema } from "@/lib/public-schemas";
import { publicBookingView, rescheduleAppointment } from "@/lib/services/booking";

// Public: needs code + phone. (Agent tool: reschedule_appointment)
const Body = codeAndPhone.extend({ newStartsAt: instantSchema });

export const POST = route(async (req) => {
  // Limits guessing booking codes: 20 look-ups or changes per hour from one address.
  if (!isAgentRequest(req)) await rateLimit([{ key: `manage:ip:${clientIp(req)}`, max: 20, windowSeconds: 3600 }]);
  const appt = await rescheduleAppointment(await readJson(req, Body));
  return publicBookingView(appt.id);
});
