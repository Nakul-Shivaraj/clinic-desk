import { expect, skipTour, test } from "./fixtures";
import { localDateOf } from "@/lib/time";
import { bookFirstOpenSlot, bookingsForPhone, bookUpToCheck, login, resetDb } from "./helpers";

let ids: Awaited<ReturnType<typeof resetDb>>;
test.beforeEach(async () => {
  ids = await resetDb();
});

test("home page shows clinic facts and the emergency line", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Sunrise Family Clinic" })).toBeVisible();
  await expect(page.getByRole("row", { name: /Sunday\s+Closed/ })).toBeVisible();
  await expect(page.getByText("Dr. Meera Iyer")).toBeVisible();
  await expect(page.getByRole("link", { name: "Call 112" })).toBeVisible();
});

test("patient books with buttons, gets a code, and reception sees it", async ({ page }) => {
  await bookUpToCheck(page, "Dr. Anita Rao", "Asha Test", "+91 98450 12345");
  // Read-back screen shows what will be booked, before anything is saved
  await expect(page.getByText("98450 12345")).toBeVisible();
  expect(await bookingsForPhone("9845012345")).toHaveLength(0);

  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page.getByRole("heading", { name: "You’re booked" })).toBeVisible();
  await expect(page.locator(".code")).toHaveText(/^[A-HJ-NP-Z2-9]{3}-[A-HJ-NP-Z2-9]{3}$/);

  const [row] = await bookingsForPhone("9845012345");
  expect(row.status).toBe("booked");

  await login(page, "reception@sunrise.test");
  await page.goto(`/dashboard/reception?date=${localDateOf(row.startsAt)}`);
  await expect(page.getByRole("cell", { name: "Asha Test" })).toBeVisible();
});

test("two people confirm the same slot at once: exactly one gets it", async ({ browser }) => {
  const [ca, cb] = [await browser.newContext(), await browser.newContext()];
  await skipTour(ca);
  await skipTour(cb);
  const a = await ca.newPage();
  const b = await cb.newPage();
  await bookUpToCheck(a, "Dr. Anita Rao", "Person A", "9000000001");
  await bookUpToCheck(b, "Dr. Anita Rao", "Person B", "9000000002");

  await Promise.all([
    a.getByRole("button", { name: "Confirm booking" }).click(),
    b.getByRole("button", { name: "Confirm booking" }).click(),
  ]);

  // Each page ends either booked, or back on "choose a time" with a notice.
  const booked = (p: typeof a) => p.getByRole("heading", { name: "You’re booked" });
  const sentBack = (p: typeof a) => p.getByRole("heading", { name: /Pick a time/ });
  await booked(a).or(sentBack(a)).waitFor();
  await booked(b).or(sentBack(b)).waitFor();
  expect([await booked(a).isVisible(), await booked(b).isVisible()].filter(Boolean)).toHaveLength(1);

  const rows = [...(await bookingsForPhone("9000000001")), ...(await bookingsForPhone("9000000002"))];
  expect(rows.filter((r) => r.status === "booked")).toHaveLength(1);
});

test("change and cancel need code + phone", async ({ page }) => {
  const appt = await bookFirstOpenSlot(ids.doctors.vikram.id, "9000000005");

  await page.goto("/manage");
  await page.getByLabel("Booking code").fill(appt.bookingCode);
  await page.getByLabel("Mobile number used to book").fill("9000000099");
  await page.getByRole("button", { name: "Find booking" }).click();
  await expect(page.getByText("No booking found with that code and phone number.")).toBeVisible();

  // Right phone: move it
  await page.getByLabel("Mobile number used to book").fill("+91 90000 00005");
  await page.getByRole("button", { name: "Find booking" }).click();
  await page.getByRole("button", { name: "Change time" }).click();
  await page.getByRole("group", { name: "Available days" }).getByRole("button").first().click();
  await page.getByRole("group", { name: "Available times" }).getByRole("button").first().click();
  await page.getByRole("button", { name: "Confirm new time" }).click();
  await expect(page.getByRole("heading", { name: "Your appointment is moved" })).toBeVisible();

  let [row] = await bookingsForPhone("9000000005");
  expect(row.startsAt.getTime()).not.toBe(appt.startsAt.getTime());
  expect(row.bookingCode).toBe(appt.bookingCode);

  // Then cancel it
  await page.goto("/manage");
  await page.getByLabel("Booking code").fill(appt.bookingCode.toLowerCase());
  await page.getByLabel("Mobile number used to book").fill("9000000005");
  await page.getByRole("button", { name: "Find booking" }).click();
  await page.getByRole("button", { name: "Cancel booking" }).click();
  await page.getByRole("button", { name: "Yes, cancel it" }).click();
  await expect(page.getByRole("heading", { name: "Your appointment is cancelled" })).toBeVisible();
  [row] = await bookingsForPhone("9000000005");
  expect(row.status).toBe("cancelled");
});

test("call-back request shows on the reception list", async ({ page }) => {
  await page.goto("/callback");
  await page.getByLabel("Your name").fill("Callback Tester");
  await page.getByLabel("Mobile number").fill("98450 99999");
  await page.getByLabel("What is it about?").fill("Lost my booking code");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByRole("heading", { name: "Request sent" })).toBeVisible();

  await login(page, "reception@sunrise.test");
  await expect(page.getByText("Callback Tester")).toBeVisible();
  await expect(page.getByText("Lost my booking code")).toBeVisible();
});

test("chat says it is waking up and points to the buttons when the AI is asleep", async ({ page }) => {
  await page.goto("/chat");
  await expect(page.getByText("Chat is waking up, buttons work now.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Book with buttons" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Send" })).toBeDisabled();
});

test("tapping a doctor on the home board opens their times", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: /Dr. Meera Iyer/ }).click();
  await expect(page.getByRole("heading", { name: "Pick a time with Dr. Meera Iyer" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Available days" }).getByRole("button").first()).toBeVisible();
});

test("light by default; the Dark mode switch is remembered", async ({ page }) => {
  await page.goto("/");
  const html = page.locator("html");
  await expect(html).not.toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Dark mode" }).click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.goto("/book");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("button", { name: "Dark mode" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Dark mode" }).click();
  await expect(html).not.toHaveAttribute("data-theme", "dark");
});

test("FAQ page lists the clinic's answers", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Questions and answers" }).click();
  await page.getByText("Is there parking at the clinic?").click();
  await expect(page.getByText(/6 car spots in the basement/)).toBeVisible();
});

test("chat button opens a chat window on any page", async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("button", { name: "Chat", exact: true }).click();
  const chat = page.getByRole("dialog", { name: "Chat with the clinic" });
  await expect(chat).toBeVisible();
  await expect(chat.getByText("Chat is waking up, buttons work now.")).toBeVisible(); // the AI is off in tests
  await page.keyboard.press("Escape");
  await expect(chat).toBeHidden();
});

test("first-time booking tour: tips, skip, and replay", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage(); // a new visitor: tour not seen yet
  await page.goto("/book");
  const tip = page.getByRole("dialog", { name: /Booking tip/ });
  await expect(tip).toContainText("Pick the doctor");
  await tip.getByRole("button", { name: "Got it" }).click();
  await expect(tip).toBeHidden();
  await page.getByRole("button", { name: /Dr. Anita Rao/ }).click();
  await expect(tip).toContainText("Pick a day");
  await tip.getByRole("button", { name: "Skip tips" }).click();
  await expect(tip).toBeHidden();
  await page.reload();
  await expect(page.getByRole("button", { name: /Dr. Anita Rao/ })).toBeVisible();
  await expect(tip).toBeHidden(); // remembered
  await page.getByRole("button", { name: "Show me how" }).click();
  await expect(tip).toContainText("Pick the doctor");
});

test("reception books a walk-in", async ({ page }) => {
  await login(page, "reception@sunrise.test");
  await page.getByText("New booking (phone call or walk-in)").click();
  await page.getByRole("combobox", { name: /^Doctor/ }).first().selectOption({ label: "Dr. Anita Rao, General Physician" });
  await page.getByRole("group", { name: "Available days" }).getByRole("button").first().click();
  await page.getByRole("group", { name: "Available times" }).getByRole("button").first().click();
  await page.getByLabel("Patient name").fill("Walk In Test");
  await page.getByLabel("Mobile number").fill("90000 55555");
  await page.getByRole("button", { name: "Book appointment" }).click();
  await expect(page.getByText(/Booked Walk In Test\. Booking code/)).toBeVisible();
});

test("staff analytics page", async ({ page }) => {
  await login(page, "admin@sunrise.test");
  await page.getByRole("link", { name: "Analytics" }).click();
  await expect(page.getByRole("heading", { name: /Analytics, last 14 days/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Bookings made per day" })).toBeVisible();
});
