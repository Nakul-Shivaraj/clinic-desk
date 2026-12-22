import { randomInt } from "node:crypto";

// No 0/O or 1/I, so codes are easy to read aloud over the phone.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const LENGTH = 6;

export function generateBookingCode(): string {
  let code = "";
  for (let i = 0; i < LENGTH; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}

/** Accepts "k7m-4qx", "K7M 4QX" etc. Returns "K7M4QX" or null. */
export function normalizeBookingCode(input: string): string | null {
  const code = input.toUpperCase().replace(/[\s-]/g, "");
  if (code.length !== LENGTH) return null;
  for (const ch of code) if (!ALPHABET.includes(ch)) return null;
  return code;
}

/** "K7M4QX" -> "K7M-4QX" for display */
export function formatBookingCode(code: string): string {
  return `${code.slice(0, 3)}-${code.slice(3)}`;
}
