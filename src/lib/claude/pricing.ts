// USD per million tokens. Update when Anthropic changes prices:
// https://platform.claude.com/docs/en/about-claude/pricing
// Cache writes are billed at 1.25x input (5-minute TTL).

interface ModelPrice {
  input: number;
  output: number;
  cacheRead: number;
}

const PRICES: Record<string, ModelPrice> = {
  "claude-fable-5-1": { input: 10, output: 50, cacheRead: 0.25 },
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2 },
  "claude-opus-5": { input: 5, output: 25, cacheRead: 0.5 },
  "claude-opus-4-8": { input: 5, output: 25, cacheRead: 0.5 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.2 },
  "claude-sonnet-5": { input: 2, output: 10, cacheRead: 0.2 },
  "claude-sonnet-4-6": { input: 3, output: 15, cacheRead: 0.3 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01 },
  "claude-haiku-4-5": { input: 1, output: 5, cacheRead: 0.1 },
};

const FALLBACK_PRICE = PRICES["claude-sonnet-5-5"];

export interface TokenCounts {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
}

export function priceFor(model: string): ModelPrice {
  return PRICES[model] ?? FALLBACK_PRICE;
}

export function estimateCostUsd(model: string, t: TokenCounts): number {
  const p = priceFor(model);
  const cost =
    t.inputTokens * p.input +
    t.outputTokens * p.output +
    (t.cacheReadTokens ?? 0) * p.cacheRead +
    (t.cacheWriteTokens ?? 0) * p.input * 1.25;
  return cost / 1_000_000;
}
