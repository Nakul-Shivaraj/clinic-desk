import { z } from "zod";
import { readJson, route } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { addException, listExceptions } from "@/lib/services/admin";
import { todayLocal } from "@/lib/time";

export const GET = route(async () => listExceptions(await requireUser(), todayLocal()));

const blankToUndefined = (v: unknown) => (v === "" || v === null ? undefined : v);
const Body = z.object({
  date: z.string(),
  doctorId: z.preprocess(blankToUndefined, z.coerce.number().int().positive().optional()),
  kind: z.enum(["closed", "changed_hours"]),
  startsAt: z.preprocess(blankToUndefined, z.string().regex(/^\d{2}:\d{2}$/).optional()),
  endsAt: z.preprocess(blankToUndefined, z.string().regex(/^\d{2}:\d{2}$/).optional()),
  note: z.string().max(200).optional(),
});

export const POST = route(async (req) => {
  const user = await requireUser();
  const body = await readJson(req, Body);
  return addException(user, { ...body, doctorId: body.doctorId ?? null });
});
