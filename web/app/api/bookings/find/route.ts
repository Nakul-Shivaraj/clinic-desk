import { readJson, route } from "@/lib/api";
import { codeAndPhone } from "@/lib/public-schemas";
import { findBookingByCodeAndPhone, publicBookingView } from "@/lib/services/booking";

// Public: POST so the phone number isn't in the URL or server logs.
export const POST = route(async (req) => {
  const { code, phone } = await readJson(req, codeAndPhone);
  const appt = await findBookingByCodeAndPhone(code, phone);
  return publicBookingView(appt.id);
});
