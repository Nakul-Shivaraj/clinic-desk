import { runMigrations } from "../db/migrate";

export default async function globalSetup() {
  await runMigrations(process.env.TEST_DATABASE_URL!);
}
