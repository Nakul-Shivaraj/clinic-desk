// Pinging the agent also wakes it up on free hosting (it sleeps when idle).
import { route } from "@/lib/api";

export const GET = route(async () => {
  const url = process.env.AGENT_URL;
  if (!url) return { ready: false };
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/health`, { signal: AbortSignal.timeout(4_000), cache: "no-store" });
    return { ready: res.ok };
  } catch {
    return { ready: false };
  }
});
