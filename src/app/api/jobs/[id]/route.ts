import { withUser } from "@/lib/auth/route";
import { connection } from "next/server";
import { errorResponse } from "@/lib/api";
import { getJob } from "@/lib/jobs/query";

async function handleGET(_request: Request, ctx: RouteContext<"/api/jobs/[id]">) {
  // Reads the database: must run per request, never be prerendered at build time.
  await connection();
  try {
    const { id } = await ctx.params;
    const job = await getJob(id);
    if (!job) return Response.json({ error: "Job offer not found", code: "not_found" }, { status: 404 });
    return Response.json(job);
  } catch (error) {
    return errorResponse(error);
  }
}

// Every route requires a signed-in user; see lib/auth/route.ts.
export const GET = withUser(handleGET);
