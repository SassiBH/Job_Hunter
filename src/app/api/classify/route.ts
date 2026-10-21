import { connection } from "next/server";
import { errorResponse } from "@/lib/api";
import { runClassification } from "@/lib/classify";
import { latestTask, startTask } from "@/lib/tasks/runner";

/** Latest classification task, or null. */
export async function GET() {
  // Reads the database: must run per request, never be prerendered at build time.
  await connection();
  try {
    return Response.json(await latestTask("classify"));
  } catch (error) {
    return errorResponse(error);
  }
}

/** Re-classify offers whose listing, home location or rules changed. */
export async function POST() {
  try {
    const { task, alreadyRunning } = await startTask("classify", runClassification);
    return Response.json({ task, alreadyRunning }, { status: alreadyRunning ? 200 : 202 });
  } catch (error) {
    return errorResponse(error);
  }
}
