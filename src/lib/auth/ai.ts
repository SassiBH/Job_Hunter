import { db } from "@/lib/db";
import { env } from "@/lib/env";
import type { AiConfig } from "./context";
import { decryptSecret } from "./crypto";

/**
 * The provider the server offers to every user (AI_PROVIDER in .env.local).
 * Only when SHARE_SERVER_AI=true: otherwise a server key would silently be
 * used (and billed) for everyone's requests.
 */
export function serverAi(): AiConfig | null {
  if (!env.SHARE_SERVER_AI) return null;
  if (env.AI_PROVIDER === "anthropic") return env.ANTHROPIC_API_KEY ? { provider: "anthropic", source: "server" } : null;
  if (env.AI_PROVIDER === "gemini") {
    return env.GEMINI_API_KEY ? { provider: "gemini", source: "server", geminiKey: env.GEMINI_API_KEY, geminiModel: env.GEMINI_MODEL } : null;
  }
  return { provider: "ollama", source: "server" };
}

/**
 * The AI a user's requests use: their own Gemini key if they chose that,
 * otherwise the server's provider. `provider: "none"` is represented as
 * a Gemini config without a key, which requireAi() reports clearly.
 */
export async function loadAiConfig(userId: string): Promise<AiConfig> {
  const settings = await db.userSettings.findUnique({ where: { userId } });
  if (settings?.aiProvider === "gemini") {
    const key = settings.geminiKeyEnc ? decryptSecret(settings.geminiKeyEnc) : null;
    return { provider: "gemini", source: "user", geminiKey: key ?? undefined, geminiModel: settings.geminiModel || env.GEMINI_MODEL };
  }
  return serverAi() ?? { provider: "gemini", source: "user" };
}
