-- Hand-written: Drizzle can't express exclusion constraints.
-- Rule: the same doctor can't have two ACTIVE bookings whose times overlap.
-- '[)' means a 09:00-09:15 slot and a 09:15-09:30 slot do NOT overlap.
-- Cancelled rows are ignored, so a cancelled slot is free again right away.
CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
ALTER TABLE "appointments"
  ADD CONSTRAINT "appointments_no_overlap"
  EXCLUDE USING gist (
    "doctor_id" WITH =,
    tstzrange("starts_at", "ends_at", '[)') WITH &&
  )
  WHERE ("status" = 'booked');
