import { withUser } from "@/lib/auth/route";
import { connection } from "next/server";
import { errorResponse } from "@/lib/api";
import { latestTask } from "@/lib/tasks/runner";

/** Latest scoring task. Scoring starts by itself after each search (see /api/search). */
async function handleGET() {
  // Reads the database: must run per request, never be prerendered at build time.
  await connection();
  try {
    return Response.json(await latestTask("score"));
  } catch (error) {
    return errorResponse(error);
  }
}

// Every route requires a signed-in user; see lib/auth/route.ts.
export const GET = withUser(handleGET);
