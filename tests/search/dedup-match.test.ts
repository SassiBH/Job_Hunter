import { describe, expect, it } from "vitest";
import { matchJob, skillHits, titleMatches } from "@/lib/search/match";
import { dedupKey, normalizeCompany, normalizeLocation, normalizeTitle } from "@/lib/search/normalize";
import { dedupeBatch, mergeFlag } from "@/lib/search/store";
import type { NormalizedJob } from "@/lib/sources/types";

const job = (overrides: Partial<NormalizedJob>): NormalizedJob => ({
  source: "test",
  externalId: "1",
  title: "Frontend Developer",
  company: "Acme",
  location: "Remote",
  description: "",
  url: "https://example.test/1",
  postedAt: null,
  tags: [],
  jobTypes: [],
  salaryText: null,
  salaryMin: null,
  salaryMax: null,
  salaryCurrency: null,
  remoteHint: null,
  visaHint: null,
  raw: null,
  ...overrides,
});

describe("normalization", () => {
  it("strips gender markers and remote suffixes from titles", () => {
    expect(normalizeTitle("Frontend Entwickler (m/w/d)")).toBe(normalizeTitle("Frontend Developer"));
    expect(normalizeTitle("Front-end Engineer - Remote")).toBe(normalizeTitle("Frontend Developer"));
    expect(normalizeTitle("Backend Developer (100% Remote)")).toBe(normalizeTitle("Backend Developer"));
  });

  it("keeps seniority, so senior and junior roles stay separate", () => {
    expect(normalizeTitle("Senior Frontend Developer")).not.toBe(normalizeTitle("Junior Frontend Developer"));
  });

  it("strips legal suffixes from companies", () => {
    expect(normalizeCompany("Beispiel GmbH")).toBe("beispiel");
    expect(normalizeCompany("Acme, Inc.")).toBe("acme");
    expect(normalizeCompany("Société Générale S.A.")).toBe("societe generale");
    // A company that is only a suffix word stays as is.
    expect(normalizeCompany("AG")).toBe("ag");
  });

  it("compares only the first location segment and folds remote variants", () => {
    expect(normalizeLocation("Berlin, Germany")).toBe(normalizeLocation("Berlin"));
    expect(normalizeLocation("Worldwide")).toBe("remote");
    expect(normalizeLocation("")).toBe("remote");
    expect(normalizeLocation("München")).toBe("munchen");
  });

  it("builds equal keys for the same offer on two sources", () => {
    expect(dedupKey({ title: "Frontend Developer (m/f/d)", company: "Acme GmbH", location: "Berlin, DE" })).toBe(
      dedupKey({ title: "Front-End Developer", company: "ACME", location: "berlin" }),
    );
  });

  it("ignores location differences between remote listings", () => {
    const a = { title: "Senior React Full-stack Developer", company: "Lemon.io", location: "Europe, USA, Canada, APAC", remoteHint: true };
    const b = { title: "Senior React Full stack Developer", company: "Lemon.io", location: "Remote", remoteHint: true };
    expect(dedupKey(a)).toBe(dedupKey(b));
    // On-site offers in different cities stay separate.
    expect(dedupKey({ ...a, location: "Berlin", remoteHint: false })).not.toBe(
      dedupKey({ ...a, location: "Munich", remoteHint: false }),
    );
  });
});

describe("dedupeBatch", () => {
  it("merges duplicates, keeping every source reference and positive flags", () => {
    const batch = dedupeBatch([
      job({ source: "a", externalId: "1", visaHint: null, description: "short" }),
      job({ source: "b", externalId: "9", title: "Front-end Engineer", visaHint: true, description: "a longer description" }),
      job({ source: "a", externalId: "2", title: "Data Analyst" }),
    ]);
    expect(batch.size).toBe(2);
    const merged = [...batch.values()][0];
    expect(merged.refs.map((r) => r.source)).toEqual(["a", "b"]);
    expect(merged.job.visaHint).toBe(true);
    expect(merged.job.description).toBe("a longer description");
  });

  it("mergeFlag prefers true, then the first known value", () => {
    expect(mergeFlag(false, true)).toBe(true);
    expect(mergeFlag(null, false)).toBe(false);
    expect(mergeFlag(false, null)).toBe(false);
    expect(mergeFlag(null, null)).toBeNull();
  });
});

describe("matching", () => {
  it("matches titles across synonyms and languages, ignoring seniority", () => {
    expect(titleMatches("Senior Front-End Engineer", "Frontend Developer")).toBe(true);
    expect(titleMatches("Frontend Entwickler (m/w/d)", "Frontend Developer")).toBe(true);
    expect(titleMatches("Backend Developer", "Frontend Developer")).toBe(false);
    expect(titleMatches("Anything", "Senior")).toBe(false);
  });

  it("counts skills in title and tags, with multi-word skills as phrases", () => {
    const j = { title: "React Native Developer", tags: ["javascript", "node.js"] };
    expect(skillHits(j, ["React Native", "JavaScript", "Node.js", "Python"])).toEqual([
      "React Native",
      "JavaScript",
      "Node.js",
    ]);
    expect(skillHits({ title: "Native speaker wanted", tags: ["react"] }, ["React Native"])).toEqual([]);
  });

  it("matchJob accepts a title match or two skill hits", () => {
    const query = { titles: ["Frontend Developer"], skills: ["React", "TypeScript", "SQL"] };
    expect(matchJob({ title: "Frontend Developer", tags: [] }, query).matched).toBe(true);
    expect(matchJob({ title: "UI Engineer", tags: ["react", "typescript"] }, query).matched).toBe(true);
    expect(matchJob({ title: "UI Engineer", tags: ["react"] }, query).matched).toBe(false);
    expect(matchJob({ title: "Accountant", tags: ["excel"] }, query).matched).toBe(false);
  });
});
