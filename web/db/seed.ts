// npm run db:seed  ->  wipes the MAIN database and fills it with fake demo data.
async function main() {
  try {
    process.loadEnvFile(".env.local");
  } catch {}
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  const password = process.env.SEED_PASSWORD || "sunrise-demo-123";

  // Imported after env is loaded, because lib/db reads DATABASE_URL on import.
  const { pool } = await import("@/lib/db");
  const { seedDemo } = await import("@/db/demo");
  const { bookings } = await seedDemo(password);

  console.log(`Seeded clinic, 3 doctors, 5 staff logins, ${bookings} bookings, 2 call-backs.`);
  console.log(`Staff logins: admin@ / reception@ / anita@ / vikram@ / meera@sunrise.test  password: ${password}`);
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
