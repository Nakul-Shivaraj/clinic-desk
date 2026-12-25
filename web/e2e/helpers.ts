import { expect, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { appointments } from "@/db/schema";
import { resetDatabase, seedBase } from "@/db/seed-data";
import { db } from "@/lib/db";
import { bookAppointment, findOpenDays, findOpenSlots } from "@/lib/services/booking";

export const PASSWORD = "e2e-password-123";

/** Fresh clinic, doctors and staff logins. No bookings. */
export async function resetDb() {
  await resetDatabase(db);
  return seedBase(db, PASSWORD);
}

export async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL(/\/dashboard\//);
}

/** Booking flow up to the "Please check your booking" screen, using the first open slot. */
export async function bookUpToCheck(page: Page, doctor: string, name: string, phone: string) {
  await page.goto("/book");
  await page.getByRole("button", { name: new RegExp(doctor) }).click();
  await page.getByRole("group", { name: "Available days" }).getByRole("button").first().click();
  await page.getByRole("group", { name: "Available times" }).getByRole("button").first().click();
  await page.getByLabel("Patient name").fill(name);
  await page.getByLabel("Mobile number").fill(phone);
  await page.getByLabel("Email").fill(`${name.toLowerCase().replace(/\W+/g, ".")}@example.com`);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Please check your booking" })).toBeVisible();
  // Test mode shows the emailed code on screen (EMAIL_DEV_MODE=true; never in production)
  const code = (await page.getByText(/your code is \d{6}/).textContent())!.match(/\d{6}/)![0];
  await page.getByLabel("Code from your email").fill(code);
}

/** Books the first open slot straight through the service (setup for other tests). */
export async function bookFirstOpenSlot(doctorId: number, phone: string) {
  const [day] = await findOpenDays(doctorId);
  const [slot] = await findOpenSlots(doctorId, day.date);
  return bookAppointment(
    { doctorId, startsAt: slot.startsAt, patientName: "Setup Patient", patientPhone: phone },
    { source: "staff" },
  );
}

export function bookingsForPhone(phone: string) {
  return db.select().from(appointments).where(eq(appointments.patientPhone, phone));
}
