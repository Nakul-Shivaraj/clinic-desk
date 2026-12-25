// Demo data for Sunrise Family Clinic. Everything here is FAKE.
import { sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { clinic, clinicHours, doctorHours, doctors, faqs, staffUsers } from "@/db/schema";
import { hashPassword } from "@/lib/password";

export async function resetDatabase(db: Db) {
  await db.execute(sql`
    TRUNCATE rate_limits, email_codes, faqs, sessions, callbacks, appointments, staff_users, schedule_exceptions,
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

  await db.insert(faqs).values(DEMO_FAQS.map(([question, answer]) => ({ question, answer })));

  return { doctors: { anita, vikram, meera }, staff };
}

// Fake demo FAQs. Never put hours, fees or open times here: those come from the schedule.
export const DEMO_FAQS: [string, string][] = [
  ["Is there parking at the clinic?", "Yes. Two-wheelers can park free in front of the clinic, and there are 6 car spots in the basement of the same building. Street parking on 9th Main fills up after 6 pm."],
  ["How can I pay?", "Pay at reception after your visit by UPI (any app), cash, or debit or credit card. We don't take payment online."],
  ["Do you accept health insurance or cashless?", "We don't offer cashless insurance. We give you a detailed bill and the prescription so you can claim the money back from your insurer."],
  ["What should I bring to my appointment?", "Bring your booking code, a photo ID, any old prescriptions and recent test reports, and a list of medicines you take."],
  ["How early should I arrive?", "Please come 10 minutes before your time. If you are more than 15 minutes late, we may move you to the next free slot."],
  ["Is the clinic wheelchair accessible?", "Yes. The clinic is on the ground floor, with a ramp at the entrance and an accessible washroom."],
  ["Which languages do the doctors speak?", "All our doctors speak English, Kannada and Hindi. Dr. Meera Iyer also speaks Tamil."],
  ["Do you do blood tests or collect reports?", "We don't have a lab. If the doctor asks for tests, reception will suggest nearby labs. Bring the reports to your next visit."],
  ["Can I walk in without booking?", "Walk-ins are seen only when a slot is free. Booking ahead is the best way to avoid waiting."],
  ["Do you handle emergencies?", "No. We are an outpatient clinic. In an emergency, call 112 or go to the nearest hospital emergency room."],
  ["Tell me about Dr. Anita Rao", "Dr. Anita Rao is our general physician (MBBS, MD General Medicine) with 15 years of experience. She sees adults for everyday illnesses and regular check-ups."],
  ["Tell me about Dr. Vikram Shetty", "Dr. Vikram Shetty is our pediatrician (MBBS, DCH) with 10 years of experience. He sees babies and children up to 16 years, including vaccination visits."],
  ["Tell me about Dr. Meera Iyer", "Dr. Meera Iyer is our dermatologist (MBBS, MD Dermatology) with 8 years of experience. She sees skin, hair and nail problems."],
];
