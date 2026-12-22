import { readJson, route } from "@/lib/api";
import { codeAndPhone, instantSchema } from "@/lib/public-schemas";
import { publicBookingView, rescheduleAppointment } from "@/lib/services/booking";

// Public: needs code + phone. (Agent tool: reschedule_appointment)
const Body = codeAndPhone.extend({ newStartsAt: instantSchema });

export const POST = route(async (req) => {
  const appt = await rescheduleAppointment(await readJson(req, Body));
  return publicBookingView(appt.id);
});
