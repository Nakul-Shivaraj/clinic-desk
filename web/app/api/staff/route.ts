import { z } from "zod";
import { readJson, route } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { createStaffUser, listStaff } from "@/lib/services/admin";

export const GET = route(async () => listStaff(await requireUser()));

const Body = z.object({
  email: z.email().max(200),
  name: z.string().trim().min(2).max(80),
  password: z.string().max(200),
  role: z.enum(["admin", "receptionist", "doctor"]),
  doctorId: z.preprocess((v) => (v === "" ? undefined : v), z.coerce.number().int().positive().optional()),
});

export const POST = route(async (req) => {
  const user = await requireUser();
  return createStaffUser(user, await readJson(req, Body));
});
