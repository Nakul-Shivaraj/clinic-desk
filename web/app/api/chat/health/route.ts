// Pinging the agent also wakes it up on free hosting (it sleeps when idle).
// While waking, the host may answer with its own "loading" page, so we check
// for the agent's real reply ({"ok": true}), not just a 200 status.
import { route } from "@/lib/api";

export const GET = route(async () => {
  const url = process.env.AGENT_URL;
  if (!url) return { ready: false };
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/health`, { signal: AbortSignal.timeout(4_000), cache: "no-store" });
    if (!res.ok) return { ready: false };
    const body = await res.json().catch(() => null);
    return { ready: body?.ok === true };
  } catch {
    return { ready: false };
  }
});
