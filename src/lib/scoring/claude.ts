import { z } from "zod";
import { callStructured } from "@/lib/claude/client";
import { keywordTokens } from "@/lib/search/normalize";

export const MatchSchema = z.object({
  score: z.number().int().min(0).max(100),
  matchedSkills: z.array(z.string()),
  missingSkills: z.array(z.string()),
  explanation: z.string(),
});

export type MatchResult = z.infer<typeof MatchSchema>;

/** Long postings are cut to keep cost bounded; requirements are usually near the top. */
export const MAX_DESCRIPTION_CHARS = 8000;

export interface ScorableOffer {
  title: string;
  company: string;
  location: string;
  description: string;
  tags: string[];
  jobTypes: string[];
}

export function offerVars(offer: ScorableOffer): Record<string, string> {
  const description =
    offer.description.length > MAX_DESCRIPTION_CHARS
      ? `${offer.description.slice(0, MAX_DESCRIPTION_CHARS)}\n[…description truncated]`
      : offer.description;
  return {
    title: offer.title,
    company: offer.company,
    location: offer.location,
    job_types: offer.jobTypes.join(", ") || "not specified",
    tags: offer.tags.join(", ") || "none",
    description: description || "(no description)",
  };
}

/**
 * Keep only matched skills that really appear in the profile text, so the UI
 * never claims a skill the candidate didn't list.
 */
export function verifyMatchedSkills(matched: string[], profileText: string): string[] {
  // Singularize so "design systems" matches "design system".
  const stem = (t: string) => (t.length > 3 && t.endsWith("s") && !t.endsWith("ss") ? t.slice(0, -1) : t);
  const tokens = (s: string) => keywordTokens(s).map(stem);
  const haystack = ` ${tokens(profileText).join(" ")} `;
  return matched.filter((skill) => {
    const t = tokens(skill);
    return t.length > 0 && haystack.includes(` ${t.join(" ")} `);
  });
}

export function cleanSkillList(skills: string[], max: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of skills) {
    const t = s.trim();
    if (t && !seen.has(t.toLowerCase())) {
      seen.add(t.toLowerCase());
      out.push(t);
    }
  }
  return out.slice(0, max);
}

export async function scoreWithClaude(offer: ScorableOffer, profileText: string): Promise<MatchResult> {
  const result = await callStructured({
    feature: "score-match",
    prompt: "score-match",
    vars: { profile: profileText, ...offerVars(offer) },
    schema: MatchSchema,
    effort: "low",
    maxTokens: 6000,
    // The profile is the same for every offer in a run: cache it.
    cacheSystem: true,
  });
  return {
    score: Math.max(0, Math.min(100, Math.round(result.score))),
    matchedSkills: cleanSkillList(verifyMatchedSkills(result.matchedSkills, profileText), 12),
    missingSkills: cleanSkillList(result.missingSkills, 8),
    explanation: result.explanation.trim(),
  };
}
