import { and, asc, eq } from "drizzle-orm";
import { callbacks } from "@/db/schema";
import { db } from "@/lib/db";
import { badRequest, notFound } from "@/lib/errors";
import { normalizeIndianMobile } from "@/lib/phone";
import { BOOKING_STAFF, requireRole, type SessionUser } from "@/lib/roles";
import { CALLBACK_PRIORITY, classifyCallback, type CallbackCategory } from "@/lib/ml/callbackModel";

/** Public: a patient (or the AI, later) asks for a staff call-back. */
export async function createCallback(input: {
  patientName: string;
  patientPhone: string;
  reason: string;
  source: "button" | "chat" | "staff";
  appointmentId?: number;
}) {
  const phone = normalizeIndianMobile(input.patientPhone);
  if (!phone) throw badRequest("Please enter a valid 10-digit Indian mobile number.");
  const name = input.patientName.trim();
  const reason = input.reason.trim();
  if (!name || name.length > 80) throw badRequest("Please enter a name.");
  if (!reason || reason.length > 500) throw badRequest("Please add a short reason (max 500 characters).");
  const [row] = await db
    .insert(callbacks)
    .values({
      patientName: name, patientPhone: phone, reason, source: input.source, appointmentId: input.appointmentId,
      ...(() => {
        const c = classifyCallback(reason); // sorted by the ML model, so urgent ones come first
        return { category: c.category, categoryConfidence: c.confidence };
      })(),
    })
    .returning();
  return row;
}

/** Open call-backs, most important first: questions for the doctor, complaints, changes... then oldest first. */
export async function listOpenCallbacks(user: SessionUser) {
  requireRole(user, BOOKING_STAFF);
  const rows = await db.select().from(callbacks).where(eq(callbacks.status, "open")).orderBy(asc(callbacks.createdAt));
  const rank = (c: CallbackCategory) => CALLBACK_PRIORITY.indexOf(c);
  return rows
    .map((r) => ({ ...r, category: (r.category ?? classifyCallback(r.reason).category) as CallbackCategory }))
    .sort((a, b) => rank(a.category) - rank(b.category) || a.createdAt.getTime() - b.createdAt.getTime());
}

export async function markCallbackDone(user: SessionUser, id: number, now = new Date()) {
  requireRole(user, BOOKING_STAFF);
  const [row] = await db
    .update(callbacks)
    .set({ status: "done", resolvedAt: now, resolvedBy: user.id })
    .where(and(eq(callbacks.id, id), eq(callbacks.status, "open")))
    .returning();
  if (!row) throw notFound("Open call-back not found.");
  return row;
}
