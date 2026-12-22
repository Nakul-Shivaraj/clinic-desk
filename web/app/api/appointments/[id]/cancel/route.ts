import { idParam, route } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { staffCancelAppointment } from "@/lib/services/appointments-staff";

type Ctx = { params: Promise<{ id: string }> };

export const POST = route<Ctx>(async (_req, { params }) => {
  const user = await requireUser();
  return staffCancelAppointment(user, idParam((await params).id));
});
