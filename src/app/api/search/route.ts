import { withUser } from "@/lib/auth/route";
import { connection } from "next/server";
import { errorResponse } from "@/lib/api";
import { buildQuery, runSearch } from "@/lib/search/run";
import { latestTask, startTask } from "@/lib/tasks/runner";

/** Latest search task (running or finished), or null. */
async function handleGET() {
  // Reads the database: must run per request, never be prerendered at build time.
  await connection();
  try {
    return Response.json(await latestTask("search"));
  } catch (error) {
    return errorResponse(error);
  }
}

/** Start a background search. Returns the running task if one is already in progress. */
async function handlePOST() {
  try {
    const query = await buildQuery();
    const { task, alreadyRunning } = await startTask("search", (report) => runSearch(query, report));
    return Response.json({ task, alreadyRunning }, { status: alreadyRunning ? 200 : 202 });
  } catch (error) {
    return errorResponse(error);
  }
}

// Every route requires a signed-in user; see lib/auth/route.ts.
export const GET = withUser(handleGET);
export const POST = withUser(handlePOST);
