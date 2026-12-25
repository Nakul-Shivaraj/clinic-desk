import { sql } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { GET } from "@/app/api/cron/reset-demo/route";
import { db } from "@/lib/db";

const call = (auth?: string) =>
  GET(new Request("http://x/api/cron/reset-demo", { headers: auth ? { authorization: auth } : {} }));

describe("daily demo reset", () => {
  afterEach(() => {
    delete process.env.CRON_SECRET;
  });

  it("is disabled when no CRON_SECRET is set", async () => {
    expect((await call("Bearer anything")).status).toBe(401);
  });

  it("refuses a wrong secret", async () => {
    process.env.CRON_SECRET = "right-secret";
    expect((await call("Bearer wrong-secret")).status).toBe(401);
    expect((await call()).status).toBe(401);
  });

  it("with the right secret, wipes and refills the demo data", async () => {
    process.env.CRON_SECRET = "right-secret";
    await db.execute(sql`delete from callbacks`);
    const res = await call("Bearer right-secret");
    expect(res.status).toBe(200);
    const { rows } = await db.execute<{ staff: number; callbacks: number }>(
      sql`select (select count(*)::int from staff_users) as staff, (select count(*)::int from callbacks) as callbacks`,
    );
    expect(rows[0]).toEqual({ staff: 5, callbacks: 3 });
  }, 180_000);
});
