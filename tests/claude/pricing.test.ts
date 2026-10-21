import { describe, expect, it } from "vitest";
import { estimateCostUsd, priceFor } from "@/lib/claude/pricing";

describe("estimateCostUsd", () => {
  it("prices Sonnet 5.5 input and output per million tokens", () => {
    // 1M input at $2 + 100k output at $10/M = $3
    expect(estimateCostUsd("claude-sonnet-5-5", { inputTokens: 1_000_000, outputTokens: 100_000 })).toBeCloseTo(3);
  });

  it("includes cache reads and writes", () => {
    const cost = estimateCostUsd("claude-sonnet-5-5", {
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 1_000_000,
      cacheWriteTokens: 1_000_000,
    });
    expect(cost).toBeCloseTo(0.2 + 2.5);
  });

  it("falls back to Sonnet pricing for unknown models", () => {
    expect(priceFor("claude-unknown")).toEqual(priceFor("claude-sonnet-5-5"));
  });
});
