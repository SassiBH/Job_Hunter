import { withUser } from "@/lib/auth/route";
import { connection } from "next/server";
import { errorResponse } from "@/lib/api";
import { runClassification } from "@/lib/classify";
import { latestTask, startTask } from "@/lib/tasks/runner";

/** Latest classification task, or null. */
async function handleGET() {
  // Reads the database: must run per request, never be prerendered at build time.
  await connection();
  try {
    return Response.json(await latestTask("classify"));
  } catch (error) {
    return errorResponse(error);
  }
}

/** Re-classify offers whose listing, home location or rules changed. */
async function handlePOST() {
  try {
    const { task, alreadyRunning } = await startTask("classify", runClassification);
    return Response.json({ task, alreadyRunning }, { status: alreadyRunning ? 200 : 202 });
  } catch (error) {
    return errorResponse(error);
  }
}

// Every route requires a signed-in user; see lib/auth/route.ts.
export const GET = withUser(handleGET);
export const POST = withUser(handlePOST);
