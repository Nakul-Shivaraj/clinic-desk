import { readJson, route } from "@/lib/api";
import { codeAndPhone } from "@/lib/public-schemas";
import { cancelAppointment, publicBookingView } from "@/lib/services/booking";

// Public: needs code + phone. (Agent tool: cancel_appointment)
export const POST = route(async (req) => {
  const appt = await cancelAppointment(await readJson(req, codeAndPhone));
  return publicBookingView(appt.id);
});
