import { connection } from "next/server";
import { errorResponse } from "@/lib/api";
import { getPreferences, savePreferences } from "@/lib/profile";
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
    return Response.json(await savePreferences(prefs));
  } catch (error) {
    return errorResponse(error);
  }
}
