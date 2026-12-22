import { route } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { listFlaggedAppointments } from "@/lib/services/appointments-staff";

export const GET = route(async () => listFlaggedAppointments(await requireUser()));
