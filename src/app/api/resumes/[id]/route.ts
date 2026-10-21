import { connection } from "next/server";
import { errorResponse } from "@/lib/api";
import { getResumeForExport, updateResume } from "@/lib/resume";
import { TailoredContentSchema } from "@/lib/resume/schema";

/** One version, plus the resolved resume (for the print view). Doesn't require resolved flags. */
export async function GET(_request: Request, ctx: RouteContext<"/api/resumes/[id]">) {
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
export async function PUT(request: Request, ctx: RouteContext<"/api/resumes/[id]">) {
  try {
    const { id } = await ctx.params;
    const content = TailoredContentSchema.parse(await request.json());
    return Response.json(await updateResume(id, content));
  } catch (error) {
    return errorResponse(error);
  }
}
