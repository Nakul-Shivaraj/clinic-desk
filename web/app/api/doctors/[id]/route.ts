import { z } from "zod";
import { idParam, readJson, route } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { updateDoctor } from "@/lib/services/admin";

type Ctx = { params: Promise<{ id: string }> };

const Body = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  specialty: z.string().trim().min(2).max(80).optional(),
  feeInr: z.coerce.number().int().min(0).max(100_000).optional(),
  slotMinutes: z.coerce.number().int().min(5).max(120).optional(),
  active: z.enum(["true", "false"]).transform((v) => v === "true").optional(),
});

export const PATCH = route<Ctx>(async (req, { params }) => {
  const user = await requireUser();
  return updateDoctor(user, idParam((await params).id), await readJson(req, Body));
});
