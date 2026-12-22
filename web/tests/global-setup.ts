// Runs once before all tests: applies migrations to the TEST database.
import { runMigrations } from "../db/migrate";

export default async function setup() {
  try {
    process.loadEnvFile(".env.local");
  } catch {}
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("Set TEST_DATABASE_URL (a separate Neon branch) to run tests.");
  if (url === process.env.DATABASE_URL)
    throw new Error("TEST_DATABASE_URL must NOT be your main database. Tests wipe it.");
  await runMigrations(url);
}
