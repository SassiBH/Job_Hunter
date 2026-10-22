import { errorResponse } from "@/lib/api";
import { clientIp, login } from "@/lib/auth/accounts";
import { isHttps, startSession } from "@/lib/auth/session";

export async function POST(request: Request) {
  try {
    const user = await login(await request.json(), clientIp(request));
    await startSession(user.id, isHttps(request));
    return Response.json({ id: user.id, email: user.email, name: user.name });
  } catch (error) {
    return errorResponse(error);
  }
}
