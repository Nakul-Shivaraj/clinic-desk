// Demo data for Sunrise Family Clinic. Everything here is FAKE.
import { sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { clinic, clinicHours, doctorHours, doctors, staffUsers } from "@/db/schema";
import { hashPassword } from "@/lib/password";

export async function resetDatabase(db: Db) {
  await db.execute(sql`
    TRUNCATE sessions, callbacks, appointments, staff_users, schedule_exceptions,
             doctor_hours, doctors, clinic_hours, clinic
    RESTART IDENTITY CASCADE`);
}

// 0 = Sun ... 6 = Sat
const MON_FRI = [1, 2, 3, 4, 5];

export async function seedBase(db: Db, password: string) {
  await db.insert(clinic).values({
    name: "Sunrise Family Clinic",
    address: "12, 9th Main Road, Jayanagar 4th Block, Bengaluru 560011 (demo address)",
    phone: "080 0000 0000",
  });

  await db.insert(clinicHours).values([
    ...MON_FRI.map((weekday) => ({ weekday, opensAt: "09:00", closesAt: "20:00" })),
    { weekday: 6, opensAt: "09:00", closesAt: "14:00" },
  ]);

  const [anita, vikram, meera] = await db
    .insert(doctors)
    .values([
      { name: "Dr. Anita Rao", specialty: "General Physician", feeInr: 400, slotMinutes: 15 },
      { name: "Dr. Vikram Shetty", specialty: "Pediatrician", feeInr: 500, slotMinutes: 20 },
      { name: "Dr. Meera Iyer", specialty: "Dermatologist", feeInr: 600, slotMinutes: 20 },
    ])
    .returning();

  await db.insert(doctorHours).values([
    ...MON_FRI.flatMap((weekday) => [
      { doctorId: anita.id, weekday, startsAt: "09:00", endsAt: "13:00" },
      { doctorId: anita.id, weekday, startsAt: "17:00", endsAt: "20:00" },
    ]),
    { doctorId: anita.id, weekday: 6, startsAt: "09:00", endsAt: "13:00" },
    ...[1, 3, 5].map((weekday) => ({ doctorId: vikram.id, weekday, startsAt: "10:00", endsAt: "14:00" })),
    { doctorId: vikram.id, weekday: 6, startsAt: "10:00", endsAt: "13:00" },
    ...[2, 4].map((weekday) => ({ doctorId: meera.id, weekday, startsAt: "16:00", endsAt: "20:00" })),
  ]);

  const passwordHash = await hashPassword(password);
  const staff = await db
    .insert(staffUsers)
    .values([
      { email: "admin@sunrise.test", name: "Kavya (Admin)", passwordHash, role: "admin" as const },
      { email: "reception@sunrise.test", name: "Manju (Reception)", passwordHash, role: "receptionist" as const },
      { email: "anita@sunrise.test", name: "Dr. Anita Rao", passwordHash, role: "doctor" as const, doctorId: anita.id },
      { email: "vikram@sunrise.test", name: "Dr. Vikram Shetty", passwordHash, role: "doctor" as const, doctorId: vikram.id },
      { email: "meera@sunrise.test", name: "Dr. Meera Iyer", passwordHash, role: "doctor" as const, doctorId: meera.id },
    ])
    .returning();

  return { doctors: { anita, vikram, meera }, staff };
}
