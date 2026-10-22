import { describe, expect, it, vi } from "vitest";
import { checkPassword, MAX_LENGTH, passwordProblems, passwordStrength } from "@/lib/auth/password";

process.env.APP_SECRET = "test-secret-for-unit-tests";

const failed = (pw: string, email = "") => checkPassword(pw, email).filter((r) => !r.ok).map((r) => r.id);

describe("password rules", () => {
  it("accepts a password that meets every rule", () => {
    expect(passwordProblems("Tr4vel-Lisbon!", "ada@example.test")).toEqual([]);
  });

  it("names each missing requirement", () => {
    expect(failed("Short1!")).toEqual(["length"]);
    expect(failed("alllowercase1!")).toEqual(["upper"]);
    expect(failed("ALLUPPERCASE1!")).toEqual(["lower"]);
    expect(failed("NoDigitsHere!")).toEqual(["digit"]);
    expect(failed("NoSymbols123x")).toEqual(["symbol"]);
    expect(failed("Aaaaa1!xyzwq")).toEqual(["repeat"]);
    expect(failed("A1!" + "b".repeat(3) + "c".repeat(MAX_LENGTH))).toContain("length");
  });

  it("refuses common passwords and the email name, ignoring case", () => {
    expect(failed("MyPassword1!")).toEqual(["common"]);
    expect(failed("Qwerty!2025x")).toEqual(["common"]);
    expect(failed("Sassi#2026xy", "sassi@example.test")).toEqual(["common"]);
    // Short email names are not a reason to refuse.
    expect(failed("Ab#2026xyzq", "ab@example.test")).toEqual([]);
  });

  it("counts non-English letters", () => {
    expect(failed("Émile-çava-9x")).toEqual([]);
  });

  it("rates strength from 0 to 4", () => {
    expect(passwordStrength("")).toBe(0);
    expect(passwordStrength("abc")).toBe(0);
    expect(passwordStrength("Tr4velLisbon")).toBe(1); // one rule short
    expect(passwordStrength("Tr4vel-Lis!")).toBe(2);
    expect(passwordStrength("Tr4vel-Lisbon!")).toBe(3);
    expect(passwordStrength("Tr4vel-Lisbon!Porto")).toBe(4);
  });
});

// changePassword, with an in-memory user and session table.
const user = { id: "u1", email: "ada@example.test", passwordHash: "" };
let sessions: { id: string; userId: string }[] = [];
vi.mock("@/lib/db", () => ({
  db: {
    user: {
      findUnique: async ({ where }: { where: { id?: string } }) => (where.id === user.id ? user : null),
      update: async ({ data }: { data: { passwordHash: string } }) => Object.assign(user, data),
    },
    session: {
      deleteMany: async ({ where }: { where: { userId: string; NOT?: { id: string } } }) => {
        sessions = sessions.filter((s) => s.userId !== where.userId || s.id === where.NOT?.id);
      },
    },
    $transaction: async (ops: Promise<unknown>[]) => Promise.all(ops),
  },
}));
vi.mock("@/lib/auth/session", () => ({ getSessionUser: async () => null }));

const { hashPassword, verifyPassword } = await import("@/lib/auth/crypto");
const { changePassword } = await import("@/lib/auth/accounts");

describe("changePassword", () => {
  it("checks the current password and the rules, then signs out other sessions", async () => {
    user.passwordHash = await hashPassword("Old-Passw0rd-x");
    sessions = [
      { id: "here", userId: "u1" },
      { id: "laptop", userId: "u1" },
      { id: "other-user", userId: "u2" },
    ];

    await expect(changePassword("u1", "wrong", "Tr4vel-Lisbon!", "here")).rejects.toThrow("current password is wrong");
    await expect(changePassword("u1", "Old-Passw0rd-x", "weak", "here")).rejects.toThrow(/stronger password/);
    await expect(changePassword("u1", "Old-Passw0rd-x", "Old-Passw0rd-x", "here")).rejects.toThrow(/different/);
    expect(sessions).toHaveLength(3);

    await changePassword("u1", "Old-Passw0rd-x", "Tr4vel-Lisbon!", "here");
    expect(await verifyPassword("Tr4vel-Lisbon!", user.passwordHash)).toBe(true);
    expect(sessions.map((s) => s.id)).toEqual(["here", "other-user"]);
  });
});
