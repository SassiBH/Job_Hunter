import { withUser } from "@/lib/auth/route";
import { connection, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api";
import { JobListParams, listJobs } from "@/lib/jobs/query";

async function handleGET(request: NextRequest) {
  // Reads the database: must run per request, never be prerendered at build time.
  await connection();
  try {
    const params = JobListParams.parse(Object.fromEntries(request.nextUrl.searchParams));
    return Response.json(await listJobs(params));
  } catch (error) {
    return errorResponse(error);
  }
}

// Every route requires a signed-in user; see lib/auth/route.ts.
export const GET = withUser(handleGET);
