// Runs all migrations in db/migrations. `--test` targets TEST_DATABASE_URL.
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";

export async function runMigrations(url: string) {
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    await migrate(drizzle(pool), { migrationsFolder: "./db/migrations" });
  } finally {
    await pool.end();
  }
}

async function main() {
  try {
    process.loadEnvFile(".env.local");
  } catch {}
  const useTest = process.argv.includes("--test");
  const url = useTest ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL;
  if (!url) throw new Error(`${useTest ? "TEST_DATABASE_URL" : "DATABASE_URL"} is not set`);
  await runMigrations(url);
  console.log(`Migrations applied to ${useTest ? "test" : "main"} database.`);
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("db/migrate.ts")) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
