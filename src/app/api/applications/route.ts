import { withUser } from "@/lib/auth/route";
import { connection } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api";
import { listApplications, saveOffer, statusCounts } from "@/lib/applications";

/** Every tracked application, plus counts per status. */
async function handleGET() {
  // Reads the database: must run per request, never be prerendered at build time.
  await connection();
  try {
    const [applications, counts] = await Promise.all([listApplications(), statusCounts()]);
    return Response.json({ applications, counts });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Start tracking an offer. */
async function handlePOST(request: Request) {
  try {
    const { offerId } = z.object({ offerId: z.string().min(1) }).parse(await request.json());
    return Response.json(await saveOffer(offerId), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}

// Every route requires a signed-in user; see lib/auth/route.ts.
export const GET = withUser(handleGET);
export const POST = withUser(handlePOST);
