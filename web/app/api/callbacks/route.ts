import { z } from "zod";
import { requestSource } from "@/lib/agent-auth";
import { readJson, route } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { createCallback, listOpenCallbacks } from "@/lib/services/callbacks";

// Staff: list open call-backs.
export const GET = route(async () => listOpenCallbacks(await requireUser()));

// Public: a patient asks the clinic to call them. (Agent tool: escalate_to_staff)
const Body = z.object({
  patientName: z.string().max(100),
  patientPhone: z.string().max(30),
  reason: z.string().max(600),
});

export const POST = route(async (req) => {
  const body = await readJson(req, Body);
  const row = await createCallback({ ...body, source: requestSource(req) });
  return { ok: true, id: row.id };
});
