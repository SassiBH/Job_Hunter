import { connection } from "next/server";
import { errorResponse } from "@/lib/api";
import { buildQuery, runSearch } from "@/lib/search/run";
import { latestTask, startTask } from "@/lib/tasks/runner";

/** Latest search task (running or finished), or null. */
export async function GET() {
  // Reads the database: must run per request, never be prerendered at build time.
  await connection();
  try {
    return Response.json(await latestTask("search"));
  } catch (error) {
    return errorResponse(error);
  }
}

/** Start a background search. Returns the running task if one is already in progress. */
export async function POST() {
  try {
    const query = await buildQuery();
    const { task, alreadyRunning } = await startTask("search", (report) => runSearch(query, report));
    return Response.json({ task, alreadyRunning }, { status: alreadyRunning ? 200 : 202 });
  } catch (error) {
    return errorResponse(error);
  }
}
