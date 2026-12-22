import { describe, expect, it } from "vitest";
import { generateBookingCode, normalizeBookingCode } from "@/lib/code";
import { normalizeIndianMobile } from "@/lib/phone";

describe("normalizeIndianMobile", () => {
  it.each([
    ["+91 98450 12345", "9845012345"],
    ["098450 12345", "9845012345"],
    ["91-98450-12345", "9845012345"],
    ["0091 9845012345", "9845012345"],
    ["(984) 501-2345", "9845012345"],
    ["6000000000", "6000000000"],
  ])("%s -> %s", (input, expected) => {
    expect(normalizeIndianMobile(input)).toBe(expected);
  });

  it.each(["5845012345", "98450123", "984501234567", "+1 415 555 0100", "98450abcde", ""])(
    "rejects %s",
    (input) => expect(normalizeIndianMobile(input)).toBeNull(),
  );
});

describe("booking codes", () => {
  it("never use 0, O, 1 or I", () => {
    for (let i = 0; i < 500; i++) expect(generateBookingCode()).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
  });
  it("accepts lowercase and dashes when typed back", () => {
    expect(normalizeBookingCode("k7m-4qx")).toBe("K7M4QX");
    expect(normalizeBookingCode("K7M 4QX")).toBe("K7M4QX");
  });
  it("rejects confusing or wrong-length codes", () => {
    expect(normalizeBookingCode("K7M4Q0")).toBeNull();
    expect(normalizeBookingCode("K7M4")).toBeNull();
  });
});
