import { connection } from "next/server";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { getSessionUser } from "@/lib/auth/session";

/** The signed-in user (or null), and whether sign-up is open. */
export async function GET() {
  await connection();
  const user = await getSessionUser();
  const signupOpen = env.ALLOW_SIGNUP || (await db.user.count()) === 0;
  return Response.json({ user, signupOpen });
}
