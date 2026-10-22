import { z } from "zod";

const commaList = z
  .string()
  .optional()
  .transform((v) => (v ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean));

const EnvSchema = z.object({
  DATABASE_URL: z.string().default("file:./prisma/dev.db"),
  ANTHROPIC_API_KEY: z.string().optional(),
  ANTHROPIC_MODEL: z.string().default("claude-sonnet-5-5"),
  ANTHROPIC_FALLBACKS: z.enum(["default", "off"]).default("default"),
  // Anyone can create an account while true; set false to close sign-up after creating yours.
  ALLOW_SIGNUP: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
  // Let every user use the server's AI (below) instead of their own key. Off by
  // default: with a paid key, all users' requests would be billed to you.
  SHARE_SERVER_AI: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  // The server's AI, offered to users when SHARE_SERVER_AI=true:
  // anthropic (paid), gemini (free tier, server's key) or ollama (local, free).
  AI_PROVIDER: z.enum(["anthropic", "gemini", "ollama"]).default("anthropic"),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default("gemini-3.8-flash"),
  OLLAMA_URL: z.string().default("http://localhost:11434"),
  OLLAMA_MODEL: z.string().default("qwen2.5:7b"),
  // How many top keyword matches are sent to Claude for scoring per run.
  SCORE_TOP_N: z.coerce.number().int().min(1).max(200).default(30),
  ADZUNA_APP_ID: z.string().optional(),
  ADZUNA_APP_KEY: z.string().optional(),
  JOOBLE_API_KEY: z.string().optional(),
  RAPIDAPI_KEY: z.string().optional(),
  // Comma-separated source ids to turn off, e.g. "remoteok,arbeitnow".
  JOB_SOURCES_DISABLED: commaList,
  // Company job boards to follow: slugs from boards.greenhouse.io/<slug>, jobs.lever.co/<slug>,
  // jobs.ashbyhq.com/<slug>, <slug>.recruitee.com and jobs.smartrecruiters.com/<Company>.
  GREENHOUSE_BOARDS: commaList,
  LEVER_BOARDS: commaList,
  ASHBY_BOARDS: commaList,
  RECRUITEE_BOARDS: commaList,
  SMARTRECRUITERS_COMPANIES: commaList,
});

export type Env = z.infer<typeof EnvSchema>;

// Empty strings in .env.local ("KEY=") should behave like unset keys.
function readEnv(): Env {
  const raw: Record<string, string | undefined> = {};
  for (const key of Object.keys(EnvSchema.shape)) {
    const value = process.env[key]?.trim();
    raw[key] = value ? value : undefined;
  }
  return EnvSchema.parse(raw);
}

export const env = readEnv();

export class MissingKeyError extends Error {
  constructor(public readonly key: string, hint: string) {
    super(`${key} is not set. ${hint}`);
    this.name = "MissingKeyError";
  }
}

export function requireAnthropicKey(): string {
  if (!env.ANTHROPIC_API_KEY) {
    throw new MissingKeyError(
      "ANTHROPIC_API_KEY",
      "Add it to .env.local (see .env.example) and restart the dev server.",
    );
  }
  return env.ANTHROPIC_API_KEY;
}

/** Which integrations are configured, for the status banner. Never exposes values. */
export function configStatus() {
  return {
    provider: env.AI_PROVIDER,
    /** The selected AI provider has what it needs (Ollama only needs to be running). */
    aiReady:
      env.AI_PROVIDER === "gemini" ? Boolean(env.GEMINI_API_KEY) : env.AI_PROVIDER === "ollama" ? true : Boolean(env.ANTHROPIC_API_KEY),
    model: env.AI_PROVIDER === "gemini" ? env.GEMINI_MODEL : env.AI_PROVIDER === "ollama" ? env.OLLAMA_MODEL : env.ANTHROPIC_MODEL,
    sources: {
      adzuna: Boolean(env.ADZUNA_APP_ID && env.ADZUNA_APP_KEY),
      jooble: Boolean(env.JOOBLE_API_KEY),
      jsearch: Boolean(env.RAPIDAPI_KEY),
    },
  };
}
