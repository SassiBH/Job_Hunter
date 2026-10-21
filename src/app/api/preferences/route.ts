import { connection } from "next/server";
import { errorResponse } from "@/lib/api";
import { runClassification } from "@/lib/classify";
import { getPreferences, savePreferences } from "@/lib/profile";
import { schedulePrefilterUpdate } from "@/lib/scoring";
import { startTask } from "@/lib/tasks/runner";
import { PreferencesSchema } from "@/schemas/preferences";

export async function GET() {
  // Reads the database: must run per request, never be prerendered at build time.
  await connection();
  try {
    return Response.json(await getPreferences());
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: Request) {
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
