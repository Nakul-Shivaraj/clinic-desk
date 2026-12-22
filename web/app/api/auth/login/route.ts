import { z } from "zod";
import { readJson, route } from "@/lib/api";
import { setSessionCookie } from "@/lib/auth";
import { unauthorized } from "@/lib/errors";
import { homePathFor } from "@/lib/roles";
import { checkLogin, createSession } from "@/lib/services/session";

const Body = z.object({ email: z.string().min(1).max(200), password: z.string().min(1).max(200) });

export const POST = route(async (req) => {
  const { email, password } = await readJson(req, Body);
  const user = await checkLogin(email, password);
  if (!user) throw unauthorized("Wrong email or password.");
  const { token, expiresAt } = await createSession(user.id);
  await setSessionCookie(token, expiresAt);
  return { role: user.role, redirectTo: homePathFor(user.role) };
});
