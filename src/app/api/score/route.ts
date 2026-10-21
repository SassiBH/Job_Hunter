import { connection } from "next/server";
import { errorResponse } from "@/lib/api";
import { requireAnthropicKey } from "@/lib/env";
import { estimateScoring, runScoring } from "@/lib/scoring";
import { latestTask, startTask } from "@/lib/tasks/runner";

/** Latest scoring task plus what the next run would cost. */
export async function GET() {
  // Reads the database: must run per request, never be prerendered at build time.
  await connection();
  try {
    const [task, estimate] = await Promise.all([latestTask("score"), estimateScoring().catch(() => null)]);
    return Response.json({ task, estimate });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Score the top keyword matches with Claude in the background. */
export async function POST() {
  try {
    // Fail fast (missing key, empty profile) instead of starting a doomed task.
    requireAnthropicKey();
    await estimateScoring();
    const { task, alreadyRunning } = await startTask("score", (report) => runScoring(report));
    return Response.json({ task, alreadyRunning }, { status: alreadyRunning ? 200 : 202 });
  } catch (error) {
    return errorResponse(error);
  }
}
