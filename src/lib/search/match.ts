import type { NormalizedJob, SearchQuery } from "@/lib/sources/types";
import { keywordTokens, SENIORITY_WORDS } from "./normalize";

// Cheap relevance filter applied to every fetched offer before it is stored.
// Phase 4 adds proper scoring; this only keeps clearly unrelated jobs out.

/** Minimum number of profile skills in title + tags for a job to match on skills alone. */
export const MIN_SKILL_HITS = 2;

export interface MatchResult {
  matched: boolean;
  reason: string;
}

/** True when every meaningful word of the target title is in the job title. */
export function titleMatches(jobTitle: string, targetTitle: string): boolean {
  const target = keywordTokens(targetTitle).filter((w) => !SENIORITY_WORDS.has(w));
  if (target.length === 0) return false;
  const job = new Set(keywordTokens(jobTitle));
  return target.every((w) => job.has(w));
}

export function skillHits(job: Pick<NormalizedJob, "title" | "tags">, skills: string[]): string[] {
  const jobTokens = keywordTokens([job.title, ...job.tags].join(" "));
  const haystack = new Set(jobTokens);
  const joined = ` ${jobTokens.join(" ")} `;
  return skills.filter((skill) => {
    const tokens = keywordTokens(skill);
    if (tokens.length === 0) return false;
    // Multi-word skills must appear as a phrase.
    return tokens.length === 1 ? haystack.has(tokens[0]) : joined.includes(` ${tokens.join(" ")} `);
  });
}

export function matchJob(job: Pick<NormalizedJob, "title" | "tags">, query: SearchQuery): MatchResult {
  const title = query.titles.find((t) => titleMatches(job.title, t));
  if (title) return { matched: true, reason: `Title matches "${title}"` };
  const hits = skillHits(job, query.skills);
  if (hits.length >= MIN_SKILL_HITS) {
    return { matched: true, reason: `Mentions ${hits.slice(0, 4).join(", ")}` };
  }
  return { matched: false, reason: "No title or skill match" };
}
