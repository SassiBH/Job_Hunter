import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { db } from "@/lib/db";
import { env, requireAnthropicKey } from "@/lib/env";
import { estimateCostUsd } from "./pricing";
import { currentAi, currentUserId } from "@/lib/auth/context";
import { loadPrompt } from "./prompts";
import { callOtherProvider, parseJson, ProviderError, requireAi } from "./providers";

export class ClaudeError extends Error {
  constructor(message: string, public readonly status = 502) {
    super(message);
    this.name = "ClaudeError";
  }
}

let client: Anthropic | undefined;

function getClient(): Anthropic {
  client ??= new Anthropic({ apiKey: requireAnthropicKey() });
  return client;
}

// Server-side refusal fallback ("default" mode) is supported on these models.
const FALLBACK_MODELS = /^claude-(sonnet-5-5|opus-5-5|opus-5|fable-5-1)$/;

type Effort = "low" | "medium" | "high" | "xhigh" | "max";

export interface StructuredCallOptions<T extends z.ZodType> {
  /** Label stored with the usage row, e.g. "extract-profile". */
  feature: string;
  /** File name in /prompts, without .md. */
  prompt: string;
  vars: Record<string, string>;
  schema: T;
  effort?: Effort;
  maxTokens?: number;
  /**
   * Mark the system prompt as a cache breakpoint. Use when many calls share the
   * same system prompt (e.g. the profile when scoring many offers); keep
   * per-call content in the user section so the prefix stays identical.
   */
  cacheSystem?: boolean;
}

/**
 * Run a prompt from /prompts and return output validated against `schema`.
 * Logs token usage and estimated cost for every call, including failed ones
 * that consumed tokens.
 */
export async function callStructured<T extends z.ZodType>(
  opts: StructuredCallOptions<T>,
): Promise<z.infer<T>> {
  const { system, user } = await loadPrompt(opts.prompt, opts.vars);
  if (currentAi().provider !== "anthropic") return callFree(opts, system, user);
  const model = env.ANTHROPIC_MODEL;
  const useFallbacks = env.ANTHROPIC_FALLBACKS === "default" && FALLBACK_MODELS.test(model);
  const started = Date.now();

  let response;
  try {
    response = await getClient().beta.messages.parse({
      model,
      max_tokens: opts.maxTokens ?? 16000,
      system: opts.cacheSystem
        ? [{ type: "text", text: system, cache_control: { type: "ephemeral" } }]
        : system,
      messages: [{ role: "user", content: user }],
      output_config: {
        format: betaZodOutputFormat(opts.schema),
        effort: opts.effort ?? "medium",
      },
      ...(useFallbacks
        ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
        : {}),
    });
  } catch (error) {
    throw toClaudeError(error);
  }

  const usage = response.usage;
  const counts = {
    inputTokens: usage.input_tokens,
    outputTokens: usage.output_tokens,
    cacheReadTokens: usage.cache_read_input_tokens ?? 0,
    cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
  };
  await db.claudeUsage.create({
    data: {
      userId: currentUserId(),
      feature: opts.feature,
      model: response.model,
      ...counts,
      estimatedCostUsd: estimateCostUsd(response.model, counts),
      stopReason: response.stop_reason,
      durationMs: Date.now() - started,
    },
  });

  if (response.stop_reason === "refusal") {
    throw new ClaudeError(
      "Claude declined this request. Try editing the input (for example, remove unusual content) and retry.",
    );
  }
  if (response.stop_reason === "max_tokens") {
    throw new ClaudeError("Claude's answer was cut off (max_tokens reached). The input may be too long.");
  }
  if (response.parsed_output == null) {
    throw new ClaudeError("Claude returned output that did not match the expected format. Please retry.");
  }
  return response.parsed_output as z.infer<T>;
}

/** Gemini / Ollama path: one retry when the JSON doesn't match the schema. Cost is logged as $0. */
async function callFree<T extends z.ZodType>(opts: StructuredCallOptions<T>, system: string, user: string): Promise<z.infer<T>> {
  requireAi();
  let prompt = user;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const started = Date.now();
    let raw;
    try {
      raw = await callOtherProvider(system, prompt, opts.schema, opts.maxTokens ?? 16000);
    } catch (error) {
      if (error instanceof ProviderError) throw new ClaudeError(error.message, error.status);
      throw error;
    }
    await db.claudeUsage.create({
      data: {
        userId: currentUserId(),
        feature: opts.feature,
        model: raw.model,
        inputTokens: raw.inputTokens,
        outputTokens: raw.outputTokens,
        estimatedCostUsd: 0,
        stopReason: null,
        durationMs: Date.now() - started,
      },
    });
    const parsed = parseJson(raw.text, opts.schema);
    if (parsed !== null) return parsed;
    prompt = `${user}\n\nYour previous answer was not valid JSON matching the schema. Reply again with only the JSON object.`;
  }
  throw new ClaudeError(`${currentAi().provider} returned output that did not match the expected format twice. Try again, or a larger model.`);
}

function toClaudeError(error: unknown): Error {
  if (error instanceof Anthropic.AuthenticationError) {
    return new ClaudeError("ANTHROPIC_API_KEY was rejected. Check the key in .env.local.", 401);
  }
  if (error instanceof Anthropic.PermissionDeniedError) {
    return new ClaudeError(`This API key cannot use model "${env.ANTHROPIC_MODEL}".`, 403);
  }
  if (error instanceof Anthropic.NotFoundError) {
    return new ClaudeError(`Model "${env.ANTHROPIC_MODEL}" was not found. Check ANTHROPIC_MODEL.`, 400);
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new ClaudeError("Claude rate limit reached. Wait a minute and retry.", 429);
  }
  if (error instanceof Anthropic.BadRequestError) {
    return new ClaudeError(`Claude rejected the request: ${error.message}`, 400);
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return new ClaudeError("Could not reach the Claude API. Check your internet connection.", 503);
  }
  if (error instanceof Anthropic.APIError) {
    return new ClaudeError(`Claude API error (${error.status}): ${error.message}`);
  }
  return error instanceof Error ? error : new Error(String(error));
}
