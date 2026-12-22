// npm run db:seed  ->  wipes the MAIN database and fills it with demo data.
async function main() {
  try {
    process.loadEnvFile(".env.local");
  } catch {}
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  const password = process.env.SEED_PASSWORD || "sunrise-demo-123";

  // Imported after env is loaded, because lib/db reads DATABASE_URL on import.
  const { db, pool } = await import("@/lib/db");
  const { resetDatabase, seedBase } = await import("@/db/seed-data");
  const { bookAppointment, findOpenSlots } = await import("@/lib/services/booking");
  const { createCallback } = await import("@/lib/services/callbacks");
  const { scheduleExceptions } = await import("@/db/schema");
  const { addDays, todayLocal, weekdayOf } = await import("@/lib/time");

  await resetDatabase(db);
  const { doctors } = await seedBase(db, password);

  const patients = [
    ["Ravi Kumar", "9000000101"], ["Lakshmi Narayan", "9000000102"], ["Arjun Hegde", "9000000103"],
    ["Priya Menon", "9000000104"], ["Suresh Gowda", "9000000105"], ["Fatima Khan", "9000000106"],
    ["Deepa Nair", "9000000107"], ["Rahul Joshi", "9000000108"],
  ];
  let p = 0;
  const nextPatient = () => patients[p++ % patients.length];

  // A few bookings over the next 4 days, through the real booking rules.
  const today = todayLocal();
  let count = 0;
  for (let d = 0; d < 4; d++) {
    const date = addDays(today, d);
    for (const doc of Object.values(doctors)) {
      const slots = await findOpenSlots(doc.id, date);
      for (const slot of slots.filter((_, i) => i % 3 === 0).slice(0, 3)) {
        const [name, phone] = nextPatient();
        await bookAppointment(
          { doctorId: doc.id, startsAt: slot.startsAt, patientName: name, patientPhone: phone },
          { source: "staff" },
        );
        count++;
      }
    }
  }

  // Dr. Meera goes on leave on a day she already has bookings -> shows as "flagged".
  let leaveDay = addDays(today, 1);
  while (![2, 4].includes(weekdayOf(leaveDay))) leaveDay = addDays(leaveDay, 1);
  for (const slot of (await findOpenSlots(doctors.meera.id, leaveDay)).slice(0, 2)) {
    const [name, phone] = nextPatient();
    await bookAppointment(
      { doctorId: doctors.meera.id, startsAt: slot.startsAt, patientName: name, patientPhone: phone },
      { source: "staff" },
    );
    count++;
  }
  await db.insert(scheduleExceptions).values([
    { date: leaveDay, doctorId: doctors.meera.id, kind: "closed", note: "Conference" },
    { date: "2027-01-26", doctorId: null, kind: "closed", note: "Republic Day" },
  ]);

  await createCallback({
    patientName: "Anand Rao", patientPhone: "+91 90000 00201", source: "chat",
    reason: "Asked a question about a medicine. Told to ask the doctor; wants a call-back.",
  });
  await createCallback({
    patientName: "Sneha Kulkarni", patientPhone: "090000 00202", source: "button",
    reason: "Wants to know if there is parking near the clinic.",
  });

  console.log(`Seeded clinic, 3 doctors, 5 staff logins, ${count} bookings, 2 call-backs.`);
  console.log(`Staff logins: admin@ / reception@ / anita@ / vikram@ / meera@sunrise.test  password: ${password}`);
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
