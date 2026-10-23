import { describe, expect, it } from "vitest";
import { bm25, normalizeScores } from "@/lib/scoring/bm25";
import { MAX_DESCRIPTION_CHARS, offerTokens, offerVars, profileForPrompt, profileHash, profileQuery } from "@/lib/scoring/profile";
import { knownSkills, matchSkills, techFit } from "@/lib/scoring/skills";
import { defaultPreferences } from "@/schemas/preferences";
import { emptyExperience, emptyProfile, type Profile } from "@/schemas/profile";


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

  it("describes the profile and the posting for letter and resume prompts", () => {
    const text = profileForPrompt(profile, prefs);
    expect(text).toContain("Hard skills: React, TypeScript, Node.js, SQL");
    expect(text).toContain("- Frontend Developer at Acme (2021 – Present)");
    const vars = offerVars({ title: "UI Engineer", company: "Globex", location: "Berlin", description: "We use React.", tags: [], jobTypes: [] });
    expect(vars).toMatchObject({ company: "Globex", job_types: "not specified", tags: "none" });
  });

  it("truncates very long descriptions", () => {
    const vars = offerVars({ title: "", company: "", location: "", description: "x".repeat(MAX_DESCRIPTION_CHARS + 50), tags: [], jobTypes: [] });
    expect(vars.description.length).toBeLessThan(MAX_DESCRIPTION_CHARS + 40);
    expect(vars.description).toMatch(/truncated\]$/);
  });
});

describe("skill matching (no AI)", () => {
  it("finds your skills in the posting, under any common spelling", () => {
    const text = "Senior Frontend Engineer. We use ReactJS, NodeJS and PostgreSQL. Nice to have: Kubernetes, CI/CD.";
    expect(matchSkills(["React", "Node.js", "SQL", "Vue"], text)).toEqual({
      matched: ["React", "Node.js"],
      missing: ["PostgreSQL", "Kubernetes", "CI/CD"],
    });
  });

  it("matches whole names only", () => {
    const text = "JavaScript, CSS and GitHub experience.";
    // Java is not JavaScript, C is not CSS, Git is not GitHub.
    expect(matchSkills(["Java", "C", "Git"], text).matched).toEqual([]);
    expect(matchSkills(["JavaScript"], text)).toEqual({ matched: ["JavaScript"], missing: ["CSS"] });
  });

  it("handles names with symbols and accents", () => {
    expect(matchSkills(["C#", ".NET", "Next.js"], "Développeur C# / .NET, Next.js").matched).toEqual(["C#", ".NET", "Next.js"]);
    expect(matchSkills(["C++"], "We write C and C++.").matched).toEqual(["C++"]);
    expect(matchSkills(["C++"], "We write C.").matched).toEqual([]);
  });

  it("reports nothing for a posting with no known skills", () => {
    expect(matchSkills(["React"], "Office manager for our Berlin team.")).toEqual({ matched: [], missing: [] });
  });

  it("doesn't report a language as missing when a framework you list is built on it", () => {
    expect(matchSkills(["React", "Symfony"], "React and JavaScript, PHP backend, some Java.").missing).toEqual(["Java"]);
  });
});

describe("technology fit (no AI)", () => {
  const yours = ["JavaScript", "TypeScript", "React", "NodeJS", "Next.js 14", "C#", "Agile Scrum"];

  it("knows skills by spelling, by names inside them and by what frameworks are built on", () => {
    const known = knownSkills(["ReactJS", "Next.js 14", "Agile Scrum", "WPF (.NET)", "Symfony1.4"]);
    for (const s of ["React", "JavaScript", "Next.js", "Agile", "Scrum", ".NET", "C#"]) expect(known.has(s)).toBe(true);
    expect(known.has("Java")).toBe(false);
  });

  it("ranks a job built on a language you don't use well below one on your stack", () => {
    const java = techFit(yours, { title: "Développeur Java React", description: "Java, Spring Boot, React." });
    const js = techFit(yours, { title: "Développeur React / Node.js", description: "React, Node.js, TypeScript." });
    expect(java).toMatchObject({ titleKnown: ["React"], titleUnknown: ["Java"] });
    expect(java.factor).toBeLessThan(0.5);
    expect(js.factor).toBeGreaterThan(1);
    // A JavaScript job is not a Java job.
    expect(techFit(yours, { title: "JavaScript Developer", description: "" }).titleUnknown).toEqual([]);
  });

  it("penalizes an unknown language in the title more than an unknown tool", () => {
    const language = techFit(yours, { title: "Python Developer", description: "" }).factor;
    const tool = techFit(yours, { title: "Kubernetes Engineer", description: "" }).factor;
    expect(language).toBeLessThan(tool);
    expect(techFit(yours, { title: "Software Engineer", description: "" }).factor).toBe(1);
  });
});
