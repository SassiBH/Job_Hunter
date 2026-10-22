import { createHash } from "node:crypto";
import { keywordTokens, SENIORITY_WORDS } from "@/lib/search/normalize";
import type { Preferences } from "@/schemas/preferences";
import type { Profile } from "@/schemas/profile";
import type { WeightedTerm } from "./bm25";

/** Changes whenever anything that affects scoring changes. */
export function profileHash(profile: Profile, prefs: Preferences): string {
  const relevant = {
    profile,
    targetTitles: prefs.targetTitles,
    seniority: prefs.seniority,
    workLanguages: prefs.workLanguages,
  };
  return createHash("sha256").update(JSON.stringify(relevant)).digest("hex").slice(0, 16);
}

/** Weighted keywords for the BM25 pre-filter. */
export function profileQuery(profile: Profile, prefs: Preferences): WeightedTerm[] {
  const terms: WeightedTerm[] = [];
  const add = (text: string, weight: number) => {
    for (const term of keywordTokens(text)) {
      if (!SENIORITY_WORDS.has(term) && term.length > 1) terms.push({ term, weight });
    }
  };
  for (const title of prefs.targetTitles) add(title, 3);
  for (const skill of profile.skills.hard) add(skill, 2);
  if (profile.title) add(profile.title, 2);
  for (const role of profile.experience.slice(0, 3)) add(role.role, 1);
  for (const project of profile.projects) for (const tech of project.technologies) add(tech, 1);
  for (const cert of profile.certifications) add(cert.name, 0.5);
  for (const skill of profile.skills.soft) add(skill, 0.3);
  return terms;
}

/** Tokens of an offer for BM25; title and tags count more than the body. */
export function offerTokens(offer: { title: string; tags: string[]; description: string }): string[] {
  const title = keywordTokens(offer.title);
  const tags = keywordTokens(offer.tags.join(" "));
  return [...title, ...title, ...title, ...tags, ...tags, ...keywordTokens(offer.description)];
}

/** Compact, deterministic text version of the profile for the scoring prompt. */
export function profileForPrompt(profile: Profile, prefs: Preferences): string {
  const lines: string[] = [];
  const push = (label: string, value: string | undefined) => value && lines.push(`${label}: ${value}`);
  push("Name", profile.name);
  push("Current title", profile.title);
  push("Target titles", prefs.targetTitles.join(", "));
  push("Seniority sought", prefs.seniority === "any" ? undefined : prefs.seniority);
  push("Summary", profile.summary);
  push("Hard skills", profile.skills.hard.join(", "));
  push("Soft skills", profile.skills.soft.join(", "));
  push("Languages", profile.languages.map((l) => `${l.language} (${l.level})`).join(", "));
  push("Can work in", prefs.workLanguages.join(", "));

  if (profile.experience.length) {
    lines.push("", "Experience:");
    for (const e of profile.experience) {
      lines.push(`- ${e.role} at ${e.company}${e.location ? `, ${e.location}` : ""} (${e.startDate || "?"} – ${e.endDate || "?"})`);
      for (const a of e.achievements) lines.push(`  • ${a}`);
    }
  }
  if (profile.education.length) {
    lines.push("", "Education:");
    for (const e of profile.education) {
      lines.push(`- ${[e.degree, e.field].filter(Boolean).join(", ")} — ${e.institution} (${e.startDate || "?"} – ${e.endDate || "?"})`);
    }
  }
  if (profile.certifications.length) {
    lines.push("", "Certifications:", ...profile.certifications.map((c) => `- ${c.name}${c.issuer ? ` (${c.issuer})` : ""}`));
  }
  if (profile.projects.length) {
    lines.push("", "Projects:");
    for (const p of profile.projects) {
      lines.push(`- ${p.name}: ${p.description}${p.technologies.length ? ` [${p.technologies.join(", ")}]` : ""}`);
    }
  }
  return lines.join("\n");
}

/** Long postings are cut to keep prompts small; requirements are usually near the top. */
export const MAX_DESCRIPTION_CHARS = 8000;

export interface PromptOffer {
  title: string;
  company: string;
  location: string;
  description: string;
  tags: string[];
  jobTypes: string[];
}

/** The posting as prompt variables, for cover letters and tailored resumes. */
export function offerVars(offer: PromptOffer): Record<string, string> {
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
