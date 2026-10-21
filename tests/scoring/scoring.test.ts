import { describe, expect, it, vi } from "vitest";
import { loadPrompt } from "@/lib/claude/prompts";
import { bm25, normalizeScores } from "@/lib/scoring/bm25";
import { MAX_DESCRIPTION_CHARS, offerVars, verifyMatchedSkills } from "@/lib/scoring/claude";
import { offerTokens, profileForPrompt, profileHash, profileQuery } from "@/lib/scoring/profile";
import { defaultPreferences } from "@/schemas/preferences";
import { emptyExperience, emptyProfile, type Profile } from "@/schemas/profile";

const callStructured = vi.fn();
vi.mock("@/lib/claude/client", () => ({ callStructured: (...args: unknown[]) => callStructured(...args) }));
vi.mock("@/lib/db", () => ({ db: {} }));

const profile: Profile = {
  ...emptyProfile(),
  name: "Ada",
  title: "Frontend Developer",
  skills: { hard: ["React", "TypeScript", "Node.js", "SQL"], soft: ["Communication"] },
  languages: [{ language: "English", level: "fluent" }],
  experience: [
    { ...emptyExperience(), role: "Frontend Developer", company: "Acme", startDate: "2021", endDate: "Present", achievements: ["Built a design system"] },
  ],
};
const prefs = { ...defaultPreferences(), targetTitles: ["Frontend Developer"], seniority: "mid" as const };

describe("bm25", () => {
  it("ranks documents with more (and rarer) query terms higher", () => {
    const docs = [
      ["frontend", "dev", "react", "ts"],
      ["backend", "dev", "go", "postgres"],
      ["frontend", "dev", "react", "react", "nextjs"],
      ["accountant", "excel"],
    ];
    const scores = bm25(docs, [
      { term: "react", weight: 2 },
      { term: "frontend", weight: 3 },
      { term: "dev", weight: 1 },
    ]);
    expect(scores[3]).toBe(0);
    expect(scores[0]).toBeGreaterThan(scores[1]);
    expect(scores[2]).toBeGreaterThan(scores[1]);
  });

  it("handles an empty corpus or query", () => {
    expect(bm25([], [{ term: "x", weight: 1 }])).toEqual([]);
    expect(bm25([["a"]], [])).toEqual([0]);
  });

  it("normalizes to 0-100 relative to the best score", () => {
    expect(normalizeScores([2, 1, 0])).toEqual([100, 50, 0]);
    expect(normalizeScores([0, 0])).toEqual([0, 0]);
  });
});

describe("profile for scoring", () => {
  it("builds a weighted query without seniority words", () => {
    const query = profileQuery(profile, { ...prefs, targetTitles: ["Senior Frontend Developer"] });
    // BM25 keeps the highest weight of a repeated term.
    const weights: Record<string, number> = {};
    for (const t of query) weights[t.term] = Math.max(t.weight, weights[t.term] ?? 0);
    expect(weights.frontend).toBe(3);
    expect(weights.react).toBe(2);
    expect(weights.nodejs).toBe(2);
    expect(weights.senior).toBeUndefined();
  });

  it("ranks a matching offer above an unrelated one", () => {
    const docs = [
      offerTokens({ title: "Senior Frontend Engineer", tags: ["react", "typescript"], description: "Build UIs with React." }),
      offerTokens({ title: "Warehouse Associate", tags: [], description: "Lift boxes." }),
    ];
    const [good, bad] = normalizeScores(bm25(docs, profileQuery(profile, prefs)));
    expect(good).toBe(100);
    expect(bad).toBe(0);
  });

  it("hash changes with the profile or relevant preferences, not with unrelated ones", () => {
    const h = profileHash(profile, prefs);
    expect(profileHash({ ...profile, summary: "changed" }, prefs)).not.toBe(h);
    expect(profileHash(profile, { ...prefs, seniority: "senior" })).not.toBe(h);
    expect(profileHash(profile, { ...prefs, homeCity: "Sfax" })).toBe(h);
  });

  it("puts the profile in the system prompt and the offer in the user message (for caching)", async () => {
    const { system, user } = await loadPrompt("score-match", {
      profile: profileForPrompt(profile, prefs),
      ...offerVars({ title: "UI Engineer", company: "Globex", location: "Berlin", description: "We use React.", tags: [], jobTypes: [] }),
    });
    expect(system).toContain("Hard skills: React, TypeScript, Node.js, SQL");
    expect(system).toContain("- Frontend Developer at Acme (2021 – Present)");
    expect(system).not.toContain("Globex");
    expect(user).toContain("Company: Globex");
    expect(user).toContain("Job type: not specified");
  });

  it("truncates very long descriptions", () => {
    const vars = offerVars({ title: "", company: "", location: "", description: "x".repeat(MAX_DESCRIPTION_CHARS + 50), tags: [], jobTypes: [] });
    expect(vars.description.length).toBeLessThan(MAX_DESCRIPTION_CHARS + 40);
    expect(vars.description).toMatch(/truncated\]$/);
  });
});

describe("Claude scoring output", () => {
  const profileText = profileForPrompt(profile, prefs);

  it("keeps only matched skills that are really in the profile", () => {
    expect(verifyMatchedSkills(["React", "node.js", "Kubernetes", "Design systems"], profileText)).toEqual([
      "React",
      "node.js",
      "Design systems",
    ]);
  });

  it("cleans the answer and caches the profile", async () => {
    const { scoreWithClaude } = await import("@/lib/scoring/claude");
    callStructured.mockResolvedValueOnce({
      score: 104,
      matchedSkills: ["React", "React", "GraphQL"],
      missingSkills: [" GraphQL ", "graphql", "German C1"],
      explanation: " Strong React fit. ",
    });
    const result = await scoreWithClaude(
      { title: "UI Engineer", company: "Globex", location: "Berlin", description: "React + GraphQL", tags: [], jobTypes: [] },
      profileText,
    );
    expect(result).toEqual({
      score: 100,
      matchedSkills: ["React"],
      missingSkills: ["GraphQL", "German C1"],
      explanation: "Strong React fit.",
    });
    expect(callStructured.mock.calls[0][0]).toMatchObject({ prompt: "score-match", cacheSystem: true, effort: "low" });
  });
});
