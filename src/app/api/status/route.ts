import { withUser } from "@/lib/auth/route";
import { connection } from "next/server";
import { currentAi } from "@/lib/auth/context";
import { aiConfigured, providerModel } from "@/lib/claude/providers";
import { configStatus } from "@/lib/env";

async function handleGET() {
  // Read env at request time, not at build time.
  await connection();
  // The AI shown is this user's: their own Gemini key, or the server's provider.
  const ai = currentAi();
  return Response.json({ ...configStatus(), provider: ai.provider, aiSource: ai.source, aiReady: aiConfigured(), model: providerModel() });
}

// Every route requires a signed-in user; see lib/auth/route.ts.
export const GET = withUser(handleGET);
