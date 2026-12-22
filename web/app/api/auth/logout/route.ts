import { route } from "@/lib/api";
import { clearSessionCookie, getSessionToken } from "@/lib/auth";
import { deleteSession } from "@/lib/services/session";

export const POST = route(async () => {
  const token = await getSessionToken();
  if (token) await deleteSession(token);
  await clearSessionCookie();
  return { ok: true };
});
