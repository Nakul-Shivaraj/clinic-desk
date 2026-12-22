// Turns "+91 98450 12345", "098450-12345", "0091 9845012345" into "9845012345".
// Returns null if it isn't a valid Indian mobile (10 digits starting 6-9).
export function normalizeIndianMobile(input: string): string | null {
  let digits = input.replace(/[\s\-().]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  if (!/^\d+$/.test(digits)) return null;

  if (digits.length === 14 && digits.startsWith("0091")) digits = digits.slice(4);
  else if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);

  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

/** "9845012345" -> "98450 12345" */
export function formatMobile(digits: string): string {
  return `${digits.slice(0, 5)} ${digits.slice(5)}`;
}
