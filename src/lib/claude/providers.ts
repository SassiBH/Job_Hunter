import { z } from "zod";
import { currentAi } from "@/lib/auth/context";
import { env, MissingKeyError } from "@/lib/env";

// Free alternatives to Claude: Google Gemini (free API tier, each user can use
// their own key) and Ollama (local models, server-wide). Both return JSON that
// is validated with the same Zod schemas as Claude's structured output. Which
// one a request uses comes from the user's settings (see lib/auth/ai.ts).

export type Provider = "anthropic" | "gemini" | "ollama";

/** Is the selected provider configured? (Ollama needs no key; it must be running.) */
export function aiConfigured(): boolean {
  const ai = currentAi();
  if (ai.provider === "gemini") return Boolean(ai.geminiKey);
  if (ai.provider === "ollama") return true;
  return Boolean(env.ANTHROPIC_API_KEY);
}

export function requireAi(): void {
  if (aiConfigured()) return;
  throw new MissingKeyError(
    "GEMINI_API_KEY",
    "No AI is set up for your account. Open Settings and add your free Gemini API key (from https://aistudio.google.com/apikey).",
  );
}

export function providerModel(): string {
  const ai = currentAi();
  if (ai.provider === "gemini") return ai.geminiModel || env.GEMINI_MODEL;
  if (ai.provider === "ollama") return env.OLLAMA_MODEL;
  return env.ANTHROPIC_MODEL;
}

export interface RawResult {
  text: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
}

export class ProviderError extends Error {
  constructor(message: string, public readonly status = 502) {
    super(message);
    this.name = "ProviderError";
  }
}

/** Ask for JSON matching `schema`; the schema is also given in the prompt for models that need it. */
export async function callOtherProvider(system: string, user: string, schema: z.ZodType, maxTokens: number): Promise<RawResult> {
  const jsonSchema = z.toJSONSchema(schema);
  const instructions = `${system}\n\nReply with a single JSON object only (no prose, no code fences) that matches this JSON Schema:\n${JSON.stringify(jsonSchema)}`;

  const ai = currentAi();
  if (ai.provider === "gemini") {
    const model = ai.geminiModel || env.GEMINI_MODEL;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": ai.geminiKey ?? "" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: instructions }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: { responseMimeType: "application/json", maxOutputTokens: maxTokens, temperature: 0.3 },
      }),
      signal: AbortSignal.timeout(180_000),
    }).catch(() => {
      throw new ProviderError("Could not reach the Gemini API. Check your internet connection.", 503);
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      const message = body?.error?.message ?? `HTTP ${res.status}`;
      throw new ProviderError(
        res.status === 429 ? `Gemini free-tier limit reached; wait and retry. (${message})` : `Gemini rejected the request: ${message}`,
        res.status === 429 ? 429 : res.status === 400 || res.status === 403 ? 400 : 502,
      );
    }
    const text = body?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
    if (!text) throw new ProviderError(`Gemini returned no text (finish reason: ${body?.candidates?.[0]?.finishReason ?? "unknown"}).`);
    return {
      text,
      model,
      inputTokens: body?.usageMetadata?.promptTokenCount ?? 0,
      outputTokens: body?.usageMetadata?.candidatesTokenCount ?? 0,
    };
  }

  // Ollama: structured output via `format` (JSON Schema), Ollama 0.5+.
  const res = await fetch(`${env.OLLAMA_URL.replace(/\/$/, "")}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: env.OLLAMA_MODEL,
      stream: false,
      format: jsonSchema,
      options: { temperature: 0.2, num_predict: maxTokens, num_ctx: 16384 },
      messages: [
        { role: "system", content: instructions },
        { role: "user", content: user },
      ],
    }),
    // Local CPU inference can be slow.
    signal: AbortSignal.timeout(15 * 60_000),
  }).catch(() => {
    throw new ProviderError(`Could not reach Ollama at ${env.OLLAMA_URL}. Install it from https://ollama.com and run "ollama pull ${env.OLLAMA_MODEL}".`, 503);
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ProviderError(`Ollama error: ${body?.error ?? `HTTP ${res.status}`}${res.status === 404 ? ` (run "ollama pull ${env.OLLAMA_MODEL}")` : ""}`);
  }
  return {
    text: body?.message?.content ?? "",
    model: env.OLLAMA_MODEL,
    inputTokens: body?.prompt_eval_count ?? 0,
    outputTokens: body?.eval_count ?? 0,
  };
}

/** Parse model text as JSON (tolerating code fences) and validate it. */
export function parseJson<T extends z.ZodType>(text: string, schema: T): z.infer<T> | null {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/, "").trim();
  try {
    const parsed = schema.safeParse(JSON.parse(cleaned));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Check a Gemini key with a free request (list models). Returns an error message, or null if valid. */
export async function checkGeminiKey(key: string): Promise<string | null> {
  try {
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", {
      headers: { "x-goog-api-key": key },
      signal: AbortSignal.timeout(20_000),
    });
    if (res.ok) return null;
    const body = await res.json().catch(() => null);
    return res.status === 400 || res.status === 401 || res.status === 403
      ? "Google rejected this key. Copy it again from https://aistudio.google.com/apikey."
      : `Google returned an error: ${body?.error?.message ?? `HTTP ${res.status}`}`;
  } catch {
    return "Could not reach Google to check the key. Check your internet connection.";
  }
}
