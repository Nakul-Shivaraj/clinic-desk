import { afterEach, describe, expect, it } from "vitest";
import { isAgentRequest, requestSource } from "@/lib/agent-auth";

const req = (key?: string) =>
  new Request("http://x/api/bookings", { headers: key ? { "x-agent-key": key } : {} });

describe("agent key", () => {
  afterEach(() => {
    delete process.env.AGENT_API_KEY;
  });

  it("only the right key marks a request as chat", () => {
    process.env.AGENT_API_KEY = "secret-123";
    expect(requestSource(req("secret-123"))).toBe("chat");
    expect(requestSource(req("secret-124"))).toBe("button");
    expect(requestSource(req())).toBe("button");
  });

  it("with no key configured, nothing counts as chat", () => {
    expect(isAgentRequest(req(""))).toBe(false);
    expect(isAgentRequest(req("anything"))).toBe(false);
  });
});
