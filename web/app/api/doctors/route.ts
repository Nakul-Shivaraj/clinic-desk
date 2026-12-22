import { z } from "zod";
import { readJson, route } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { createDoctor, listDoctorsWithHours } from "@/lib/services/admin";

// Public: active doctors with weekly hours.
export const GET = route(async () => listDoctorsWithHours());

const Body = z.object({
  name: z.string().trim().min(2).max(80),
  specialty: z.string().trim().min(2).max(80),
  feeInr: z.coerce.number().int().min(0).max(100_000),
  slotMinutes: z.coerce.number().int().min(5).max(120),
});

export const POST = route(async (req) => {
  const user = await requireUser();
  return createDoctor(user, await readJson(req, Body));
});
