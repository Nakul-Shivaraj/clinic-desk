import { z } from "zod";
import { requestSource } from "@/lib/agent-auth";
import { readJson, route } from "@/lib/api";
import { doctorIdSchema, instantSchema } from "@/lib/public-schemas";
import { bookAppointment, publicBookingView } from "@/lib/services/booking";

// Public: book a slot. (Agent tool: book_appointment)
const Body = z.object({
  doctorId: doctorIdSchema,
  startsAt: instantSchema,
  patientName: z.string().max(100),
  patientPhone: z.string().max(30),
});

export const POST = route(async (req) => {
  const body = await readJson(req, Body);
  const appt = await bookAppointment(body, { source: requestSource(req) });
  return publicBookingView(appt.id);
});
