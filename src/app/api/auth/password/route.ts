import { cookies } from "next/headers";
import { z } from "zod";
import { errorResponse } from "@/lib/api";
import { changePassword } from "@/lib/auth/accounts";
import { currentUserId } from "@/lib/auth/context";
import { sha256 } from "@/lib/auth/crypto";
import { withUser } from "@/lib/auth/route";
import { SESSION_COOKIE } from "@/lib/auth/session";

const Body = z.object({ currentPassword: z.string().min(1, "Enter your current password"), newPassword: z.string() });

/** Change your password; other devices are signed out. */
async function handlePOST(request: Request) {
  try {
    const { currentPassword, newPassword } = Body.parse(await request.json());
    const token = (await cookies()).get(SESSION_COOKIE)?.value;
    await changePassword(currentUserId(), currentPassword, newPassword, token ? sha256(token) : null);
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
}

export const POST = withUser(handlePOST);
