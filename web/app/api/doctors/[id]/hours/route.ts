import { z } from "zod";
import { idParam, readJson, route } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { setDoctorHours } from "@/lib/services/admin";

type Ctx = { params: Promise<{ id: string }> };

// Body: { hours: "Mon 09:00-13:00, 17:00-20:00\nSat 09:00-13:00" }
const Body = z.object({ hours: z.string().max(2000) });

export const PUT = route<Ctx>(async (req, { params }) => {
  const user = await requireUser();
  const { hours } = await readJson(req, Body);
  return setDoctorHours(user, idParam((await params).id), hours);
});
