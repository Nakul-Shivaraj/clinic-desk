import { beforeEach, describe, expect, it } from "vitest";
import { checkLogin, createSession, deleteSession, getUserBySessionToken, SESSION_DAYS } from "@/lib/services/session";
import { freshDb, TEST_PASSWORD } from "../helpers";

beforeEach(async () => {
  await freshDb();
});

describe("staff login", () => {
  it("right password logs in, with the right role", async () => {
    const user = await checkLogin("Reception@Sunrise.test ", TEST_PASSWORD);
    expect(user?.role).toBe("receptionist");
  });
  it("wrong password or unknown email fails", async () => {
    expect(await checkLogin("reception@sunrise.test", "wrong")).toBeNull();
    expect(await checkLogin("nobody@sunrise.test", TEST_PASSWORD)).toBeNull();
  });
  it("session works until it expires or is deleted", async () => {
    const user = (await checkLogin("anita@sunrise.test", TEST_PASSWORD))!;
    const { token } = await createSession(user.id);
    expect((await getUserBySessionToken(token))?.doctorId).toBe(user.doctorId);

    const afterExpiry = new Date(Date.now() + (SESSION_DAYS + 1) * 86_400_000);
    expect(await getUserBySessionToken(token, afterExpiry)).toBeNull();

    await deleteSession(token);
    expect(await getUserBySessionToken(token)).toBeNull();
  });
});
