// Cookie handling. Only used inside Next.js (pages + API routes).
import { cookies } from "next/headers";
import { unauthorized } from "@/lib/errors";
import type { SessionUser } from "@/lib/roles";
import { getUserBySessionToken } from "@/lib/services/session";

export const SESSION_COOKIE = "clinic_session";

export async function setSessionCookie(token: string, expiresAt: Date) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, // JS in the browser can't read it
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax", // not sent on cross-site POSTs
    path: "/",
    expires: expiresAt,
  });
}

export async function getSessionToken(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const token = await getSessionToken();
  return token ? getUserBySessionToken(token) : null;
}

/** For API routes: 401 if not logged in. Role checks happen in the services. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw unauthorized();
  return user;
}
