import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { faqs } from "@/db/schema";
import { db } from "@/lib/db";
import { createFaq, deleteFaq, listFaqs, updateFaq } from "@/lib/services/admin";
import { freshDb, statusOf } from "../helpers";

let t: Awaited<ReturnType<typeof freshDb>>;
beforeEach(async () => {
  t = await freshDb();
});

const fakeVector = `[${Array(768).fill(0.01).join(",")}]`;

describe("FAQs", () => {
  it("demo FAQs are seeded and not yet read by the chat", async () => {
    const list = await listFaqs(t.admin);
    expect(list.length).toBeGreaterThanOrEqual(10);
    expect(list.every((f) => !f.ready)).toBe(true);
  });

  it("only admins can change FAQs", async () => {
    expect(await statusOf(() => listFaqs(t.reception))).toBe(403);
    expect(await statusOf(() => createFaq(t.reception, { question: "Is there Wi-Fi?", answer: "Yes, free Wi-Fi." }))).toBe(403);
    expect(await statusOf(() => createFaq(t.drAnita, { question: "Is there Wi-Fi?", answer: "Yes, free Wi-Fi." }))).toBe(403);
  });

  it("editing the words clears the embedding so the chat re-reads it", async () => {
    const { id } = await createFaq(t.admin, { question: "Is there Wi-Fi?", answer: "Yes, free Wi-Fi in the waiting room." });
    await db.execute(sql`update faqs set embedding = ${fakeVector}::vector, embedded_at = now() where id = ${id}`);
    expect((await listFaqs(t.admin)).find((f) => f.id === id)!.ready).toBe(true);

    await updateFaq(t.admin, id, { active: false }); // not a text change: keeps the embedding
    expect((await listFaqs(t.admin)).find((f) => f.id === id)!.ready).toBe(true);

    await updateFaq(t.admin, id, { answer: "Yes, ask reception for the password." });
    const [row] = await db.select().from(faqs).where(eq(faqs.id, id));
    expect(row.embedding).toBeNull();
    expect(row.active).toBe(false);
  });

  it("checks lengths and deletes", async () => {
    expect(await statusOf(() => createFaq(t.admin, { question: "Hi", answer: "Too short question" }))).toBe(400);
    const { id } = await createFaq(t.admin, { question: "Is there Wi-Fi?", answer: "Yes, free Wi-Fi." });
    await deleteFaq(t.admin, id);
    expect(await statusOf(() => deleteFaq(t.admin, id))).toBe(404);
  });
});
