import { z } from "zod";
import { isAgentRequest, requestSource } from "@/lib/agent-auth";
import { clientIp, rateLimit } from "@/lib/rate-limit";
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
  if (!isAgentRequest(req)) await rateLimit([{ key: `callback:ip:${clientIp(req)}`, max: 5, windowSeconds: 3600 }]);
  const row = await createCallback({ ...body, source: requestSource(req) });
  return { ok: true, id: row.id };
});
