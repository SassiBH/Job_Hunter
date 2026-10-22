import { withUser } from "@/lib/auth/route";
import { connection } from "next/server";
import { errorResponse } from "@/lib/api";
import { getResumeForExport, updateResume } from "@/lib/resume";
import { TailoredContentSchema } from "@/lib/resume/schema";

/** One version, plus the resolved resume (for the print view). Doesn't require resolved flags. */
async function handleGET(_request: Request, ctx: RouteContext<"/api/resumes/[id]">) {
  // Reads the database: must run per request, never be prerendered at build time.
  await connection();
  try {
    const { id } = await ctx.params;
    return Response.json(await getResumeForExport(id, false));
  } catch (error) {
    return errorResponse(error);
  }
}

/** Save edits; the rules are re-run and flags updated. */
async function handlePUT(request: Request, ctx: RouteContext<"/api/resumes/[id]">) {
  try {
    const { id } = await ctx.params;
    const content = TailoredContentSchema.parse(await request.json());
    return Response.json(await updateResume(id, content));
  } catch (error) {
    return errorResponse(error);
  }
}

// Every route requires a signed-in user; see lib/auth/route.ts.
export const GET = withUser(handleGET);
export const PUT = withUser(handlePUT);
