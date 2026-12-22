// No 0/O or 1/I, so codes are easy to read aloud over the phone.
// Uses Web Crypto, so this file also works in the browser.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 letters
const LENGTH = 6;

export function generateBookingCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(LENGTH));
  let code = "";
  for (const b of bytes) code += ALPHABET[b % 32]; // 256 % 32 == 0, so no bias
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
