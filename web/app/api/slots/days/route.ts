import { route } from "@/lib/api";
import { doctorIdSchema } from "@/lib/public-schemas";
import { findOpenDays } from "@/lib/services/booking";

// Public: GET /api/slots/days?doctorId=1 -> days in the next 30 with open slots
export const GET = route(async (req) => {
  const doctorId = doctorIdSchema.parse(new URL(req.url).searchParams.get("doctorId"));
  return findOpenDays(doctorId);
});
