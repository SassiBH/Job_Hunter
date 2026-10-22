import { withUser } from "@/lib/auth/route";
import { connection } from "next/server";
import { errorResponse } from "@/lib/api";
import { runClassification } from "@/lib/classify";
import { getPreferences, savePreferences } from "@/lib/profile";
import { schedulePrefilterUpdate } from "@/lib/scoring";
import { startTask } from "@/lib/tasks/runner";
import { PreferencesSchema } from "@/schemas/preferences";

async function handleGET() {
  // Reads the database: must run per request, never be prerendered at build time.
  await connection();
  try {
    return Response.json(await getPreferences());
  } catch (error) {
    return errorResponse(error);
  }
}

async function handlePUT(request: Request) {
  try {
    const prefs = PreferencesSchema.parse(await request.json());
    const before = await getPreferences();
    const saved = await savePreferences(prefs);
    schedulePrefilterUpdate();
    // Local vs relocation and remote eligibility depend on the home location.
    if (before.homeCountry !== saved.homeCountry || before.homeCity !== saved.homeCity) {
      await startTask("classify", runClassification);
    }
    return Response.json(saved);
  } catch (error) {
    return errorResponse(error);
  }
}

// Every route requires a signed-in user; see lib/auth/route.ts.
export const GET = withUser(handleGET);
export const PUT = withUser(handlePUT);
