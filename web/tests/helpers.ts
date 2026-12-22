import { db } from "@/lib/db";
import { resetDatabase, seedBase } from "@/db/seed-data";
import type { SessionUser } from "@/lib/roles";
import { localToUtc } from "@/lib/time";

// A fixed "now" so tests never depend on today's date:
// Monday 7 Jan 2030, 08:00 in Bengaluru.
export const NOW = localToUtc("2030-01-07", 8 * 60);
export const MON = "2030-01-07";
export const TUE = "2030-01-08";
export const SUN = "2030-01-13";
export const at = (date: string, hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return localToUtc(date, h * 60 + m);
};

export const TEST_PASSWORD = "test-password-123";

export async function freshDb() {
  await resetDatabase(db);
  const { doctors, staff } = await seedBase(db, TEST_PASSWORD);
  const asUser = (email: string): SessionUser => {
    const s = staff.find((x) => x.email === email)!;
    return { id: s.id, email: s.email, name: s.name, role: s.role, doctorId: s.doctorId };
  };
  return {
    doctors,
    admin: asUser("admin@sunrise.test"),
    reception: asUser("reception@sunrise.test"),
    drAnita: asUser("anita@sunrise.test"),
    drVikram: asUser("vikram@sunrise.test"),
  };
}

/** Run fn and return the AppError status it throws (or "no error"). */
export async function statusOf(fn: () => Promise<unknown>): Promise<number | "no error"> {
  try {
    await fn();
    return "no error";
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (typeof status === "number") return status;
    throw e;
  }
}
