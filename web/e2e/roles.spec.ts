import { expect, test } from "@playwright/test";
import { login, resetDb } from "./helpers";

let ids: Awaited<ReturnType<typeof resetDb>>;
test.beforeEach(async () => {
  ids = await resetDb();
});

test("not logged in: staff pages and APIs are closed", async ({ page }) => {
  await page.goto("/dashboard/reception");
  await expect(page).toHaveURL(/\/login$/);
  expect((await page.request.get("/api/callbacks")).status()).toBe(401);
});

test("doctor: own schedule only", async ({ page }) => {
  await login(page, "anita@sunrise.test");
  await expect(page).toHaveURL(/\/dashboard\/doctor$/);

  await page.goto("/dashboard/admin");
  await expect(page).toHaveURL(/\/dashboard\/doctor$/);

  const other = await page.request.get(`/api/appointments?doctorId=${ids.doctors.vikram.id}`);
  expect(other.status()).toBe(403);
  const own = await page.request.get(`/api/appointments?doctorId=${ids.doctors.anita.id}`);
  expect(own.status()).toBe(200);
});

test("receptionist: can't add staff or holidays", async ({ page }) => {
  await login(page, "reception@sunrise.test");
  const staff = await page.request.post("/api/staff", {
    data: { email: "x@sunrise.test", name: "Xx", password: "long-enough-pw", role: "admin" },
  });
  expect(staff.status()).toBe(403);
  const holiday = await page.request.post("/api/exceptions", { data: { date: "2030-01-01", kind: "closed" } });
  expect(holiday.status()).toBe(403);
});

test("admin: can open setup and add a holiday", async ({ page }) => {
  await login(page, "admin@sunrise.test");
  await expect(page.getByRole("heading", { name: "Doctors and weekly hours" })).toBeVisible();
  const holiday = await page.request.post("/api/exceptions", { data: { date: "2030-01-01", kind: "closed", note: "Test" } });
  expect(holiday.status()).toBe(200);
});
