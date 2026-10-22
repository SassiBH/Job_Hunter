import { loadAiConfig } from "./ai";
import { runWithContext } from "./context";
import { getSessionUser } from "./session";

/**
 * Wrap a route handler so it only runs for a signed-in user, inside that
 * user's context (see context.ts). Unauthenticated requests get 401.
 */
export function withUser<Args extends unknown[]>(handler: (...args: Args) => Promise<Response>) {
  return async (...args: Args): Promise<Response> => {
    const user = await getSessionUser();
    if (!user) return Response.json({ error: "Please sign in.", code: "unauthorized" }, { status: 401 });
    const ai = await loadAiConfig(user.id);
    return runWithContext({ userId: user.id, ai }, () => handler(...args));
  };
}
