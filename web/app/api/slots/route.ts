import { route } from "@/lib/api";
import { dateSchema, doctorIdSchema } from "@/lib/public-schemas";
import { findOpenSlots } from "@/lib/services/booking";

// Public: GET /api/slots?doctorId=1&date=2026-12-22  (Agent tool: find_open_slots)
export const GET = route(async (req) => {
  const url = new URL(req.url);
  const doctorId = doctorIdSchema.parse(url.searchParams.get("doctorId"));
  const date = dateSchema.parse(url.searchParams.get("date"));
  return findOpenSlots(doctorId, date);
});
