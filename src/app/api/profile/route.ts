import { connection } from "next/server";
import { errorResponse } from "@/lib/api";
import { getProfile, saveProfile } from "@/lib/profile";
import { schedulePrefilterUpdate } from "@/lib/scoring";
import { ProfileSchema } from "@/schemas/profile";

export async function GET() {
  // Reads the database: must run per request, never be prerendered at build time.
  await connection();
  try {
    return Response.json(await getProfile());
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: Request) {
  try {
    const profile = ProfileSchema.parse(await request.json());
    const saved = await saveProfile(profile);
    schedulePrefilterUpdate();
    return Response.json(saved);
  } catch (error) {
    return errorResponse(error);
  }
}
