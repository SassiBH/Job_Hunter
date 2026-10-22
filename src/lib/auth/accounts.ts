import { z } from "zod";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { hashPassword, verifyPassword } from "./crypto";

export class AuthError extends Error {
  constructor(message: string, public readonly status = 400) {
    super(message);
    this.name = "AuthError";
  }
}

export const Credentials = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(200),
  password: z.string().min(8, "Use at least 8 characters").max(200),
  name: z.string().trim().max(100).optional(),
});

// --- simple brute-force protection (per email and per IP, in memory) -------------

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 10;
const globalForAuth = globalThis as unknown as { loginFailures?: Map<string, { count: number; first: number }> };
const failures = (globalForAuth.loginFailures ??= new Map());

function tooManyFailures(keys: string[]): boolean {
  const now = Date.now();
  return keys.some((k) => {
    const f = failures.get(k);
    if (f && now - f.first > WINDOW_MS) failures.delete(k);
    return (failures.get(k)?.count ?? 0) >= MAX_FAILURES;
  });
}

function recordFailure(keys: string[]) {
  const now = Date.now();
  for (const k of keys) {
    const f = failures.get(k);
    if (!f || now - f.first > WINDOW_MS) failures.set(k, { count: 1, first: now });
    else f.count++;
  }
}

// --- accounts ---------------------------------------------------------------------

/**
 * Create an account. The first account also takes over data created before
 * accounts existed (rows without an owner), so nothing is lost on upgrade.
 */
export async function register(input: z.input<typeof Credentials>) {
  const { email, password, name } = Credentials.parse(input);
  const userCount = await db.user.count();
  if (userCount > 0 && !env.ALLOW_SIGNUP) throw new AuthError("Sign-up is closed on this server.", 403);
  if (await db.user.findUnique({ where: { email } })) throw new AuthError("An account with this email already exists.", 409);

  const passwordHash = await hashPassword(password);
  return db.$transaction(async (tx) => {
    const user = await tx.user.create({ data: { email, name: name ?? "", passwordHash } });
    if (userCount === 0) {
      await tx.profile.updateMany({ where: { userId: null }, data: { userId: user.id } });
      await tx.jobOffer.updateMany({ where: { userId: null }, data: { userId: user.id } });
      await tx.task.updateMany({ where: { userId: null }, data: { userId: user.id } });
      await tx.claudeUsage.updateMany({ where: { userId: null }, data: { userId: user.id } });
    }
    return user;
  });
}

export async function login(input: { email: string; password: string }, ip: string) {
  const email = String(input.email ?? "").trim().toLowerCase();
  const keys = [`email:${email}`, `ip:${ip}`];
  if (tooManyFailures(keys)) throw new AuthError("Too many failed attempts. Try again in 15 minutes.", 429);
  const user = await db.user.findUnique({ where: { email } });
  // Same message for unknown email and wrong password.
  if (!user || !(await verifyPassword(String(input.password ?? ""), user.passwordHash))) {
    recordFailure(keys);
    throw new AuthError("Wrong email or password.", 401);
  }
  failures.delete(`email:${email}`);
  return user;
}

export function clientIp(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0].trim() || request.headers.get("x-real-ip") || "local";
}
