import { z } from "zod";
import { readJson, route } from "@/lib/api";
import { setSessionCookie } from "@/lib/auth";
import { unauthorized } from "@/lib/errors";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { homePathFor } from "@/lib/roles";
import { checkLogin, createSession } from "@/lib/services/session";

const Body = z.object({ email: z.string().min(1).max(200), password: z.string().min(1).max(200) });

export const POST = route(async (req) => {
  const { email, password } = await readJson(req, Body);
  // Slows down password guessing: per address, and per account.
  await rateLimit([
    { key: `login:ip:${clientIp(req)}`, max: 20, windowSeconds: 900 },
    { key: `login:email:${email.trim().toLowerCase()}`, max: 8, windowSeconds: 900 },
  ]);
  const user = await checkLogin(email, password);
  if (!user) throw unauthorized("Wrong email or password.");
  const { token, expiresAt } = await createSession(user.id);
  await setSessionCookie(token, expiresAt);
  return { role: user.role, redirectTo: homePathFor(user.role) };
});
