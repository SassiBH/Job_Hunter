import { errorResponse } from "@/lib/api";
import { env } from "@/lib/env";
import { detectKind, extractResumeText, ResumeParseError } from "@/lib/parsing";
import { extractProfile, getProfile, saveProfile } from "@/lib/profile";
import { schedulePrefilterUpdate } from "@/lib/scoring";
import { emptyProfile } from "@/schemas/profile";

// Extraction with Claude can take a while on long resumes.
export const maxDuration = 120;

export async function POST(request: Request) {
  try {
    const form = await request.formData().catch(() => {
      throw new ResumeParseError("The upload could not be read. Please try again.");
    });
    const file = form.get("file");
    if (!(file instanceof File)) throw new ResumeParseError("No file was uploaded.");

    const buffer = new Uint8Array(await file.arrayBuffer());
    const rawText = await extractResumeText(buffer, file.name, file.type);
    const resume = { rawText, fileName: file.name };

    // Without a Claude key, keep the extracted text so the user can fill the
    // form by hand, and say why nothing was auto-filled.
    if (!env.ANTHROPIC_API_KEY) {
      const existing = await getProfile();
      const stored = await saveProfile(existing?.profile ?? emptyProfile(), resume);
      return Response.json({
        ...stored,
        warning:
          "Resume text was extracted, but ANTHROPIC_API_KEY is not set, so the profile was not filled automatically. Add the key to .env.local and upload again, or fill the form by hand.",
      });
    }

    const profile = await extractProfile(rawText, detectKind(file.name, file.type));
    const saved = await saveProfile(profile, resume);
    schedulePrefilterUpdate();
    return Response.json(saved);
  } catch (error) {
    return errorResponse(error);
  }
}
