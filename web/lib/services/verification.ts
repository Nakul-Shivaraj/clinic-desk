// Email codes: prove the email belongs to the person booking.
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { emailCodes } from "@/db/schema";
import { db } from "@/lib/db";
import { emailDevMode, normalizeEmail, sendEmail } from "@/lib/email";
import { badRequest } from "@/lib/errors";

export const CODE_MINUTES = 10;
export const MAX_ATTEMPTS = 5;
const BAD_CODE = "That code is wrong or has expired. Check your email, or ask for a new code.";

const hashCode = (salt: string, code: string) => createHash("sha256").update(`${salt}:${code}`).digest("hex");

export function cleanEmail(input: string): string {
  const e = normalizeEmail(input);
  if (!e) throw badRequest("Please enter a valid email address.");
  return e;
}

/** Emails a fresh 6-digit code. In dev mode the code is also returned (never in production). */
export async function startEmailVerification(rawEmail: string, now = new Date()) {
  const email = cleanEmail(rawEmail);
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const salt = randomBytes(16).toString("hex");
  // Older unused codes for this email stop working.
  await db.update(emailCodes).set({ usedAt: now }).where(and(eq(emailCodes.email, email), isNull(emailCodes.usedAt)));
  await db.insert(emailCodes).values({
    email, salt, codeHash: hashCode(salt, code), expiresAt: new Date(now.getTime() + CODE_MINUTES * 60_000),
  });
  await sendEmail({
    to: email,
    subject: `${code} is your Sunrise Family Clinic code`,
    text: `Your code is ${code}.\n\nEnter it to confirm your booking. It works for ${CODE_MINUTES} minutes.\nIf you didn’t ask for this, you can ignore this email.`,
  });
  return { email, devCode: emailDevMode() ? code : undefined };
}

/** Checks the latest code for this email. Wrong tries count; after 5 the code stops working. */
export async function checkEmailCode(rawEmail: string, rawCode: string, now = new Date()) {
  const email = cleanEmail(rawEmail);
  const code = (rawCode ?? "").replace(/\s/g, "");
  const [row] = await db
    .select()
    .from(emailCodes)
    .where(and(eq(emailCodes.email, email), isNull(emailCodes.usedAt), gt(emailCodes.expiresAt, now)))
    .orderBy(desc(emailCodes.createdAt))
    .limit(1);
  if (!row || row.attempts >= MAX_ATTEMPTS || !/^\d{6}$/.test(code)) throw badRequest(BAD_CODE, "bad_code");
  const ok = timingSafeEqual(Buffer.from(hashCode(row.salt, code)), Buffer.from(row.codeHash));
  if (!ok) {
    await db.update(emailCodes).set({ attempts: sql`${emailCodes.attempts} + 1` }).where(eq(emailCodes.id, row.id));
    throw badRequest(BAD_CODE, "bad_code");
  }
  return { email, codeId: row.id };
}

export async function markCodeUsed(codeId: number, now = new Date()) {
  await db.update(emailCodes).set({ usedAt: now }).where(eq(emailCodes.id, codeId));
}
