import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";


vi.mock("@/lib/env", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/env")>();
  return {
    ...actual,
    env: new Proxy(actual.env, {
      get(target, key) {
        if (key === "OLLAMA_MODEL") return "qwen-test";
        if (key === "OLLAMA_URL") return "http://localhost:11434";
        return target[key as keyof typeof target];
      },
    }),
  };
});

const usage = vi.fn();
vi.mock("@/lib/db", () => ({ db: { claudeUsage: { create: (...a: unknown[]) => usage(...a) } } }));

const { callOtherProvider, parseJson, aiConfigured } = await import("@/lib/claude/providers");
const { callStructured, ClaudeError } = await import("@/lib/claude/client");
const { runWithContext } = await import("@/lib/auth/context");

// Provider and key come from the signed-in user's settings (request context).
const as = <T,>(provider: "gemini" | "ollama", fn: () => Promise<T>) =>
  runWithContext({ userId: "u1", ai: { provider, source: "user", geminiKey: "gemini-secret", geminiModel: "gemini-test" } }, fn);

const Schema = z.object({ score: z.number(), notes: z.array(z.string()) });

function mockFetch(...responses: { status?: number; body: unknown }[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const r = responses[Math.min(calls.length - 1, responses.length - 1)];
    return new Response(JSON.stringify(r.body), { status: r.status ?? 200 });
  });
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
  usage.mockClear();
});

describe("Gemini", () => {
  it("sends the key in a header (not the URL), asks for JSON, and returns text and token counts", async () => {
    const calls = mockFetch({ body: { candidates: [{ content: { parts: [{ text: '{"score": 7, "notes": []}' }] } }], usageMetadata: { promptTokenCount: 120, candidatesTokenCount: 30 } } });
    const result = await as("gemini", () => callOtherProvider("SYSTEM", "USER", Schema, 2000));
    expect(calls[0].url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent");
    expect(calls[0].url).not.toContain("secret");
    expect((calls[0].init.headers as Record<string, string>)["x-goog-api-key"]).toBe("gemini-secret");
    const body = JSON.parse(String(calls[0].init.body));
    expect(body.generationConfig).toMatchObject({ responseMimeType: "application/json", maxOutputTokens: 2000 });
    expect(body.systemInstruction.parts[0].text).toContain('"score"'); // the JSON schema is in the instructions
    expect(result).toEqual({ text: '{"score": 7, "notes": []}', model: "gemini-test", inputTokens: 120, outputTokens: 30 });
  });

  it("explains free-tier limits", async () => {
    mockFetch({ status: 429, body: { error: { message: "Quota exceeded" } } });
    await expect(as("gemini", () => callOtherProvider("S", "U", Schema, 100))).rejects.toThrow(/free-tier limit reached.*Quota exceeded/);
  });
});

describe("Ollama", () => {
  it("passes the JSON schema as `format` and reads the message", async () => {
    const calls = mockFetch({ body: { message: { content: '{"score": 3, "notes": ["a"]}' }, prompt_eval_count: 50, eval_count: 10 } });
    const result = await as("ollama", () => callOtherProvider("S", "U", Schema, 500));
    expect(calls[0].url).toBe("http://localhost:11434/api/chat");
    const body = JSON.parse(String(calls[0].init.body));
    expect(body).toMatchObject({ model: "qwen-test", stream: false, format: { type: "object" } });
    expect(result.outputTokens).toBe(10);
    expect(as("ollama", async () => aiConfigured())).resolves.toBe(true);
  });

  it("tells you how to start Ollama when it isn't running", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("fetch failed");
    });
    await expect(as("ollama", () => callOtherProvider("S", "U", Schema, 100))).rejects.toThrow(/ollama pull qwen-test/);
  });
});

describe("JSON handling", () => {
  it("accepts code fences and rejects invalid shapes", () => {
    expect(parseJson('```json\n{"score": 1, "notes": []}\n```', Schema)).toEqual({ score: 1, notes: [] });
    expect(parseJson('{"score": "high"}', Schema)).toBeNull();
    expect(parseJson("not json", Schema)).toBeNull();
  });

  it("callStructured retries once on bad JSON, logs usage at $0, then succeeds", async () => {
    const calls = mockFetch(
      { body: { message: { content: "Sure! Here it is" }, prompt_eval_count: 5, eval_count: 5 } },
      { body: { message: { content: '{"score": 9, "notes": []}' }, prompt_eval_count: 6, eval_count: 6 } },
    );
    const result = await as("ollama", () => callStructured({ feature: "test", prompt: "extract-profile", vars: { resume_text: "R", file_kind: "PDF" }, schema: Schema }));
    expect(result).toEqual({ score: 9, notes: [] });
    expect(calls).toHaveLength(2);
    expect(JSON.parse(String(calls[1].init.body)).messages[1].content).toMatch(/not valid JSON/);
    expect(usage).toHaveBeenCalledTimes(2);
    expect(usage.mock.calls[0][0].data).toMatchObject({ userId: "u1", feature: "test", model: "qwen-test", estimatedCostUsd: 0 });
  });

  it("gives up with a clear error after two bad answers", async () => {
    mockFetch({ body: { message: { content: "nope" } } });
    await expect(
      as("ollama", () => callStructured({ feature: "test", prompt: "extract-profile", vars: { resume_text: "R", file_kind: "PDF" }, schema: Schema })),
    ).rejects.toBeInstanceOf(ClaudeError);
  });
});
