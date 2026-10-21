import { errorResponse } from "@/lib/api";
import { getProfile, saveProfile } from "@/lib/profile";
import { ProfileSchema } from "@/schemas/profile";

export async function GET() {
  try {
    return Response.json(await getProfile());
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: Request) {
  try {
    const profile = ProfileSchema.parse(await request.json());
    return Response.json(await saveProfile(profile));
  } catch (error) {
    return errorResponse(error);
  }
}
