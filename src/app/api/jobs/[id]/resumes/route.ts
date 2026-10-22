import { withUser } from "@/lib/auth/route";
import { connection } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api";
import { LETTER_LANGUAGES, type LetterLanguage } from "@/lib/letters/languages";
import { generateResume, listResumes } from "@/lib/resume";

// Tailoring plus the honesty review are two Claude calls.
export const maxDuration = 180;

const GenerateBody = z.object({
  language: z
    .string()
    .default("auto")
    .refine((l) => LETTER_LANGUAGES.some((x) => x.code === l), "Unsupported language"),
});

/** All tailored versions for this offer, newest first. */
async function handleGET(_request: Request, ctx: RouteContext<"/api/jobs/[id]/resumes">) {
  // Reads the database: must run per request, never be prerendered at build time.
  await connection();
  try {
    const { id } = await ctx.params;
    return Response.json(await listResumes(id));
  } catch (error) {
    return errorResponse(error);
  }
}

/** Tailor a new version with Claude, then validate it. */
async function handlePOST(request: Request, ctx: RouteContext<"/api/jobs/[id]/resumes">) {
  try {
    const { id } = await ctx.params;
    const { language } = GenerateBody.parse(await request.json().catch(() => ({})));
    return Response.json(await generateResume(id, language as LetterLanguage), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}

// Every route requires a signed-in user; see lib/auth/route.ts.
export const GET = withUser(handleGET);
export const POST = withUser(handlePOST);
