import { describe, expect, it, vi } from "vitest";

// A fixed secret, so the test never creates .data/app-secret.
process.env.APP_SECRET = "test-secret-for-unit-tests";

const users = new Map<string, { id: string; email: string; passwordHash: string }>();
vi.mock("@/lib/db", () => ({
  db: {
    user: { findUnique: async ({ where }: { where: { email: string } }) => users.get(where.email) ?? null },
  },
}));
vi.mock("@/lib/auth/session", () => ({ getSessionUser: async () => null }));

const { hashPassword, verifyPassword, encryptSecret, decryptSecret, sha256 } = await import("@/lib/auth/crypto");
const { login } = await import("@/lib/auth/accounts");
const { withUser } = await import("@/lib/auth/route");
const { currentUserId, runWithContext } = await import("@/lib/auth/context");

describe("passwords", () => {
  it("hashes with a random salt and verifies", async () => {
    const a = await hashPassword("correct horse battery");
    const b = await hashPassword("correct horse battery");
    expect(a).not.toBe(b);
    expect(a).toMatch(/^scrypt\$16384\$8\$1\$/);
    expect(await verifyPassword("correct horse battery", a)).toBe(true);
    expect(await verifyPassword("wrong password", a)).toBe(false);
    expect(await verifyPassword("anything", "garbage")).toBe(false);
  });
});

describe("encrypted API keys", () => {
  it("round-trips and never stores the plain key", () => {
    const stored = encryptSecret("AIzaSy-secret-key");
    expect(stored).not.toContain("AIzaSy");
    expect(decryptSecret(stored)).toBe("AIzaSy-secret-key");
    // Same input, different ciphertext (random IV).
    expect(encryptSecret("AIzaSy-secret-key")).not.toBe(stored);
  });

  it("rejects tampered or foreign values", () => {
    const [v, iv, tag, data] = encryptSecret("key").split(":");
    const flipped = Buffer.from(data, "base64");
    flipped[0] ^= 1;
    expect(decryptSecret([v, iv, tag, flipped.toString("base64")].join(":"))).toBeNull();
    expect(decryptSecret("not-encrypted")).toBeNull();
  });

  it("session ids are hashes of the cookie token", () => {
    expect(sha256("token")).toHaveLength(64);
    expect(sha256("token")).not.toContain("token");
  });
});

describe("login", () => {
  it("gives the same answer for unknown email and wrong password, then locks after repeated failures", async () => {
    users.set("ada@example.test", { id: "u1", email: "ada@example.test", passwordHash: await hashPassword("right-password") });
    await expect(login({ email: "nobody@example.test", password: "x" }, "1.1.1.1")).rejects.toThrow("Wrong email or password.");
    await expect(login({ email: "ADA@example.test ", password: "nope" }, "2.2.2.2")).rejects.toThrow("Wrong email or password.");
    await expect(login({ email: "ada@example.test", password: "right-password" }, "2.2.2.2")).resolves.toMatchObject({ id: "u1" });

    for (let i = 0; i < 10; i++) await login({ email: "ada@example.test", password: "bad" }, "3.3.3.3").catch(() => {});
    await expect(login({ email: "ada@example.test", password: "right-password" }, "4.4.4.4")).rejects.toThrow(/Too many failed attempts/);
  });
});

describe("protected routes", () => {
  it("answer 401 without a session and never run the handler", async () => {
    const handler = vi.fn(async () => Response.json({ secret: true }));
    const res = await withUser(handler)();
    expect(res.status).toBe(401);
    expect(handler).not.toHaveBeenCalled();
  });

  it("library code can't run outside a user's context", () => {
    expect(() => currentUserId()).toThrow(/No signed-in user/);
    expect(runWithContext({ userId: "u9", ai: { provider: "ollama", source: "server" } }, () => currentUserId())).toBe("u9");
  });
});
