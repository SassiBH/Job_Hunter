import { withUser } from "@/lib/auth/route";
import { z } from "zod";
import { errorResponse } from "@/lib/api";
import { removeApplication, updateApplication } from "@/lib/applications";
import { STATUSES } from "@/lib/applications/status";

const Update = z.object({
  status: z.enum(STATUSES).optional(),
  notes: z.string().max(20000).optional(),
  coverLetterId: z.string().nullable().optional(),
  resumeId: z.string().nullable().optional(),
});

/** Change status, notes or attached documents. */
async function handlePATCH(request: Request, ctx: RouteContext<"/api/applications/[id]">) {
  try {
    const { id } = await ctx.params;
    return Response.json(await updateApplication(id, Update.parse(await request.json())));
  } catch (error) {
    return errorResponse(error);
  }
}

/** Stop tracking. The offer and its documents are kept. */
async function handleDELETE(_request: Request, ctx: RouteContext<"/api/applications/[id]">) {
  try {
    const { id } = await ctx.params;
    await removeApplication(id);
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
}

// Every route requires a signed-in user; see lib/auth/route.ts.
export const PATCH = withUser(handlePATCH);
export const DELETE = withUser(handleDELETE);
