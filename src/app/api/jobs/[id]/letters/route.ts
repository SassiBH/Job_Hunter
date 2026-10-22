import { withUser } from "@/lib/auth/route";
import { connection } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api";
import { generateLetter, listLetters } from "@/lib/letters";
import { LETTER_LANGUAGES, TONES, type LetterLanguage } from "@/lib/letters/languages";

// Generating a letter is a single Claude call; allow time for long postings.
export const maxDuration = 120;

const GenerateBody = z.object({
  tone: z.enum(TONES).default("formal"),
  language: z
    .string()
    .default("auto")
    .refine((l) => LETTER_LANGUAGES.some((x) => x.code === l), "Unsupported language"),
});

/** All versions for this offer, newest first. */
async function handleGET(_request: Request, ctx: RouteContext<"/api/jobs/[id]/letters">) {
  // Reads the database: must run per request, never be prerendered at build time.
  await connection();
  try {
    const { id } = await ctx.params;
    return Response.json(await listLetters(id));
  } catch (error) {
    return errorResponse(error);
  }
}

/** Generate a new version with Claude. */
async function handlePOST(request: Request, ctx: RouteContext<"/api/jobs/[id]/letters">) {
  try {
    const { id } = await ctx.params;
    const { tone, language } = GenerateBody.parse(await request.json().catch(() => ({})));
    return Response.json(await generateLetter(id, tone, language as LetterLanguage), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}

// Every route requires a signed-in user; see lib/auth/route.ts.
export const GET = withUser(handleGET);
export const POST = withUser(handlePOST);
