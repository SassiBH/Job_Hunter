import { withUser } from "@/lib/auth/route";
import { connection } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api";
import { getLetterForExport, updateLetter } from "@/lib/letters";

const UpdateBody = z.object({
  subject: z.string().max(300),
  body: z.string().min(1, "The letter is empty").max(20000),
});

/** One letter with its header (sender, date, recipient), for the editor and print view. */
async function handleGET(_request: Request, ctx: RouteContext<"/api/letters/[id]">) {
  // Reads the database: must run per request, never be prerendered at build time.
  await connection();
  try {
    const { id } = await ctx.params;
    return Response.json(await getLetterForExport(id));
  } catch (error) {
    return errorResponse(error);
  }
}

/** Save your edits to this version. */
async function handlePUT(request: Request, ctx: RouteContext<"/api/letters/[id]">) {
  try {
    const { id } = await ctx.params;
    const { subject, body } = UpdateBody.parse(await request.json());
    return Response.json(await updateLetter(id, subject, body));
  } catch (error) {
    return errorResponse(error);
  }
}

// Every route requires a signed-in user; see lib/auth/route.ts.
export const GET = withUser(handleGET);
export const PUT = withUser(handlePUT);
