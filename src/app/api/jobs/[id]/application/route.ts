import { withUser } from "@/lib/auth/route";
import { connection } from "next/server";
import { errorResponse } from "@/lib/api";
import { getApplicationForOffer } from "@/lib/applications";

/** The application for this offer, or null if it isn't tracked. */
async function handleGET(_request: Request, ctx: RouteContext<"/api/jobs/[id]/application">) {
  // Reads the database: must run per request, never be prerendered at build time.
  await connection();
  try {
    const { id } = await ctx.params;
    return Response.json(await getApplicationForOffer(id));
  } catch (error) {
    return errorResponse(error);
  }
}

// Every route requires a signed-in user; see lib/auth/route.ts.
export const GET = withUser(handleGET);
