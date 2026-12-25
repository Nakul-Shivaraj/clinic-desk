import { z } from "zod";
import { isAgentRequest } from "@/lib/agent-auth";
import { readJson, route } from "@/lib/api";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { cleanEmail, startEmailVerification } from "@/lib/services/verification";

// Public: email a 6-digit code before booking. (Agent: during a chat booking.)
const Body = z.object({ email: z.string().max(200) });

export const POST = route(async (req) => {
  const { email } = await readJson(req, Body);
  const clean = cleanEmail(email);
  await rateLimit([
    { key: `otp:email:${clean}`, max: 3, windowSeconds: 600 }, // nobody's inbox gets flooded
    ...(isAgentRequest(req) ? [] : [{ key: `otp:ip:${clientIp(req)}`, max: 10, windowSeconds: 3600 }]),
  ]);
  const { devCode } = await startEmailVerification(clean);
  return { sent: true, devCode };
});
