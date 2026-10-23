import { connection } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api";
import { serverAi } from "@/lib/auth/ai";
import { AuthError } from "@/lib/auth/accounts";
import { currentUserId } from "@/lib/auth/context";
import { encryptSecret } from "@/lib/auth/crypto";
import { withUser } from "@/lib/auth/route";
import { checkGeminiKey } from "@/lib/claude/providers";
import { db } from "@/lib/db";
import { env } from "@/lib/env";

const SERVER_NAMES = { anthropic: "Claude (server key)", gemini: "Gemini (server key)", ollama: "Ollama (local model on the server)" };

/** The user's AI settings. The key itself is never returned, only its last 4 characters. */
async function handleGET() {
  await connection();
  try {
    const settings = await db.userSettings.findUnique({ where: { userId: currentUserId() } });
    const server = serverAi();
    return Response.json({
      aiProvider: settings?.aiProvider ?? "server",
      geminiKeyLast4: settings?.geminiKeyLast4 ?? null,
      geminiModel: settings?.geminiModel || env.GEMINI_MODEL,
      aiHonestyReview: settings?.aiHonestyReview ?? false,
      server: server ? { available: true, name: SERVER_NAMES[server.provider] } : { available: false, name: null },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

const Update = z.object({
  aiProvider: z.enum(["server", "gemini"]),
  /** A new key; omit or leave empty to keep the saved one. */
  geminiKey: z.string().trim().max(200).optional(),
  geminiModel: z.string().trim().max(100).regex(/^[\w.-]*$/, "Invalid model name").optional(),
  removeGeminiKey: z.boolean().optional(),
});

/** Save the AI choice. A new Gemini key is checked with Google (free request) before it is stored encrypted. */
async function handlePUT(request: Request) {
  try {
    const userId = currentUserId();
    const input = Update.parse(await request.json());
    const existing = await db.userSettings.findUnique({ where: { userId } });

    const data: { aiProvider: string; geminiKeyEnc?: string | null; geminiKeyLast4?: string | null; geminiModel?: string | null } = {
      aiProvider: input.aiProvider,
    };
    if (input.removeGeminiKey) {
      data.geminiKeyEnc = null;
      data.geminiKeyLast4 = null;
    }
    if (input.geminiKey) {
      const problem = await checkGeminiKey(input.geminiKey);
      if (problem) throw new AuthError(problem, 400);
      data.geminiKeyEnc = encryptSecret(input.geminiKey);
      data.geminiKeyLast4 = input.geminiKey.slice(-4);
    }
    if (input.geminiModel !== undefined) data.geminiModel = input.geminiModel || null;

    const hasKey = data.geminiKeyEnc !== undefined ? Boolean(data.geminiKeyEnc) : Boolean(existing?.geminiKeyEnc);
    // Removing your key is always allowed; AI features then ask you to add one.
    if (input.aiProvider === "gemini" && !hasKey && !input.removeGeminiKey) {
      throw new AuthError("Paste your Gemini API key to use Gemini.", 400);
    }
    if (input.aiProvider === "server" && !serverAi()) throw new AuthError("This server has no shared AI. Add your own Gemini key instead.", 400);

    await db.userSettings.upsert({ where: { userId }, create: { userId, ...data }, update: data });
    return handleGET();
  } catch (error) {
    return errorResponse(error);
  }
}

const Options = z.object({ aiHonestyReview: z.boolean() });

/** Options that don't touch the AI provider or key, saved on their own. */
async function handlePATCH(request: Request) {
  try {
    const userId = currentUserId();
    const data = Options.parse(await request.json());
    await db.userSettings.upsert({ where: { userId }, create: { userId, ...data }, update: data });
    return handleGET();
  } catch (error) {
    return errorResponse(error);
  }
}

export const GET = withUser(handleGET);
export const PUT = withUser(handlePUT);
export const PATCH = withUser(handlePATCH);
