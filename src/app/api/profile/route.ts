import { withUser } from "@/lib/auth/route";
import { connection } from "next/server";
import { errorResponse } from "@/lib/api";
import { getProfile, saveProfile } from "@/lib/profile";
import { schedulePrefilterUpdate } from "@/lib/scoring";
import { ProfileSchema } from "@/schemas/profile";

async function handleGET() {
  // Reads the database: must run per request, never be prerendered at build time.
  await connection();
  try {
    return Response.json(await getProfile());
  } catch (error) {
    return errorResponse(error);
  }
}

async function handlePUT(request: Request) {
  try {
    const profile = ProfileSchema.parse(await request.json());
    const saved = await saveProfile(profile);
    schedulePrefilterUpdate();
    return Response.json(saved);
  } catch (error) {
    return errorResponse(error);
  }
}

// Every route requires a signed-in user; see lib/auth/route.ts.
export const GET = withUser(handleGET);
export const PUT = withUser(handlePUT);
