import { z } from "zod";
import { readJson, route } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { doctorIdSchema, instantSchema } from "@/lib/public-schemas";
import { staffBookAppointment } from "@/lib/services/appointments-staff";

// Reception: book for a patient on the phone or at the desk.
const Body = z.object({
  doctorId: doctorIdSchema,
  startsAt: instantSchema,
  patientName: z.string().max(100),
  patientPhone: z.string().max(30),
  patientEmail: z.string().max(200).optional(),
});

export const POST = route(async (req) => {
  const user = await requireUser();
  return staffBookAppointment(user, await readJson(req, Body));
});
