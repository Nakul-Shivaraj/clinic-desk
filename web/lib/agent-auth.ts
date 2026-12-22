// The AI agent calls our public API with a shared secret, so its bookings and
// call-backs are tagged "chat" (for analytics and the per-phone limit).
import { timingSafeEqual } from "node:crypto";

export function isAgentRequest(req: Request): boolean {
  const expected = process.env.AGENT_API_KEY;
  const given = req.headers.get("x-agent-key");
  if (!expected || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function requestSource(req: Request): "chat" | "button" {
  return isAgentRequest(req) ? "chat" : "button";
}
