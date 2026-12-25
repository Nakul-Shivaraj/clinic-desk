import { z } from "zod";
import { isAgentRequest, requestSource } from "@/lib/agent-auth";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { readJson, route } from "@/lib/api";
import { doctorIdSchema, instantSchema } from "@/lib/public-schemas";
import { bookAppointment, publicBookingView } from "@/lib/services/booking";

// Public: book a slot. (Agent tool: book_appointment)
const Body = z.object({
  doctorId: doctorIdSchema,
  startsAt: instantSchema,
  patientName: z.string().max(100),
  patientPhone: z.string().max(30),
  patientEmail: z.string().max(200),
  emailCode: z.string().max(12),
});

export const POST = route(async (req) => {
  const body = await readJson(req, Body);
  if (!isAgentRequest(req)) await rateLimit([{ key: `book:ip:${clientIp(req)}`, max: 10, windowSeconds: 3600 }]);
  const appt = await bookAppointment(body, { source: requestSource(req) });
  return publicBookingView(appt.id);
});
