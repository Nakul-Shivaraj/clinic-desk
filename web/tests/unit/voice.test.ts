import { describe, expect, it } from "vitest";
import { speakableText } from "@/lib/voice";

describe("reading replies aloud", () => {
  it("reads booking codes letter by letter and rupees as words", () => {
    expect(speakableText("Booked! Your code is VSH-Y6Z.\nFee: ₹400")).toBe("Booked! Your code is V S H, Y 6 Z. Fee: 400 rupees");
  });
  it("skips test-mode notes and links", () => {
    expect(speakableText("Reply with the code. (Test mode, no email sent: the code is 123456.) https://x.y")).toBe("Reply with the code.");
  });
});
