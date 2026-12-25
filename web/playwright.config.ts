import { defineConfig, devices } from "@playwright/test";

try {
  process.loadEnvFile(".env.local");
} catch {}

// End-to-end tests run the real app against the TEST database (it gets wiped).
const testDb = process.env.TEST_DATABASE_URL;
if (!testDb) throw new Error("Set TEST_DATABASE_URL to run e2e tests.");
// This file also runs inside each test worker, after the swap below, so only check once.
if (!process.env.E2E_USING_TEST_DB) {
  if (testDb === process.env.DATABASE_URL) throw new Error("TEST_DATABASE_URL must not be your main database.");
  process.env.DATABASE_URL = testDb; // so test helpers talk to the test DB too
  process.env.E2E_USING_TEST_DB = "1";
}

const PORT = 3105;
const CI = !!process.env.CI;

export default defineConfig({
  testDir: "./e2e",
  workers: 1, // tests share one database
  fullyParallel: false,
  timeout: 90_000,
  expect: { timeout: 20_000 },
  retries: CI ? 1 : 0,
  reporter: CI ? [["list"], ["html", { open: "never" }]] : "list",
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    // CI tests the production build; locally the dev server is fine.
    command: CI ? `npm run start -- -p ${PORT}` : `npm run dev -- -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: false,
    timeout: 180_000,
    // AGENT_URL points nowhere, so chat tests see the "waking up" state.
    env: { DATABASE_URL: testDb, AGENT_URL: "http://127.0.0.1:9", AGENT_API_KEY: "e2e-agent-key", EMAIL_DEV_MODE: "true" },
  },
});
