import { route } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { badRequest } from "@/lib/errors";
import { listAppointmentsForDay } from "@/lib/services/appointments-staff";
import { isValidDate, todayLocal } from "@/lib/time";

// GET /api/appointments?date=2026-12-21&doctorId=2
export const GET = route(async (req) => {
  const user = await requireUser();
  const url = new URL(req.url);
  const date = url.searchParams.get("date") ?? todayLocal();
  if (!isValidDate(date)) throw badRequest("Date must look like 2026-12-21.");
  const rawDoctor = url.searchParams.get("doctorId");
  const doctorId = rawDoctor ? Number(rawDoctor) : undefined;
  if (doctorId !== undefined && !Number.isInteger(doctorId)) throw badRequest("Invalid doctorId.");
  return listAppointmentsForDay(user, { date, doctorId });
});
