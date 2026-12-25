// Runs in each test file before it loads: point the app's DB at the test DB.
import { afterAll } from "vitest";

try {
  process.loadEnvFile(".env.local");
} catch {}
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.EMAIL_DEV_MODE = "true"; // codes are returned instead of emailed

afterAll(async () => {
  const { pool } = await import("@/lib/db");
  await pool.end();
});
