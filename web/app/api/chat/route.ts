// The browser talks to the AI only through here, so the agent's address and
// secret stay on the server.
import { z } from "zod";
import { readJson, route } from "@/lib/api";
import { AppError } from "@/lib/errors";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const maxDuration = 60;

const Body = z.object({
  threadId: z.uuid(),
  message: z.string().trim().min(1, "Please type a message.").max(600, "Please keep it under 600 characters."),
});

export const POST = route(async (req) => {
  const { threadId, message } = await readJson(req, Body);
  // Protects the free AI quota from one visitor or a bot.
  await rateLimit([{ key: `chat:ip:${clientIp(req)}`, max: 40, windowSeconds: 600 }]);
  const url = process.env.AGENT_URL;
  if (!url) throw new AppError(503, "Chat is not available right now.", "agent_offline");

  let res: Response;
  try {
    res = await fetch(`${url.replace(/\/$/, "")}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-agent-key": process.env.AGENT_API_KEY ?? "" },
      body: JSON.stringify({ thread_id: threadId, message }),
      signal: AbortSignal.timeout(58_000),
    });
  } catch (err) {
    if ((err as Error).name === "TimeoutError")
      throw new AppError(504, "That took too long. Please send your message again.", "agent_timeout");
    throw new AppError(503, "Chat is waking up. The buttons work now.", "agent_offline");
  }
  if (!res.ok) throw new AppError(502, "Chat had a problem. Please try again or use the buttons.", "agent_error");
  return res.json();
});
