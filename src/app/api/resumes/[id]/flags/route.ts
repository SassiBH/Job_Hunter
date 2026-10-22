import { withUser } from "@/lib/auth/route";
import { z } from "zod";
import { errorResponse } from "@/lib/api";
import { setFlagDismissed } from "@/lib/resume";

const Body = z.object({ flagId: z.string().min(1), dismissed: z.boolean() });

/** Dismiss (or restore) one honesty flag. */
async function handlePOST(request: Request, ctx: RouteContext<"/api/resumes/[id]/flags">) {
  try {
    const { id } = await ctx.params;
    const { flagId, dismissed } = Body.parse(await request.json());
    return Response.json(await setFlagDismissed(id, flagId, dismissed));
  } catch (error) {
    return errorResponse(error);
  }
}

// Every route requires a signed-in user; see lib/auth/route.ts.
export const POST = withUser(handlePOST);
