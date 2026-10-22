import { withUser } from "@/lib/auth/route";
import { connection } from "next/server";
import { errorResponse } from "@/lib/api";
import { getTask } from "@/lib/tasks/runner";

async function handleGET(_request: Request, ctx: RouteContext<"/api/tasks/[id]">) {
  // Reads the database: must run per request, never be prerendered at build time.
  await connection();
  try {
    const { id } = await ctx.params;
    const task = await getTask(id);
    if (!task) return Response.json({ error: "Task not found", code: "not_found" }, { status: 404 });
    return Response.json(task);
  } catch (error) {
    return errorResponse(error);
  }
}

// Every route requires a signed-in user; see lib/auth/route.ts.
export const GET = withUser(handleGET);
