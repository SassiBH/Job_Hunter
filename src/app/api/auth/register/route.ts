import { errorResponse } from "@/lib/api";
import { register } from "@/lib/auth/accounts";
import { isHttps, startSession } from "@/lib/auth/session";

/** Create an account and sign in. */
export async function POST(request: Request) {
  try {
    const user = await register(await request.json());
    await startSession(user.id, isHttps(request));
    return Response.json({ id: user.id, email: user.email, name: user.name }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
