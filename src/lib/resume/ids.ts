import type { Profile } from "@/schemas/profile";
import type { TailoredContent } from "./schema";

// Stable ids for profile items, derived from their position:
//   experience e0, e1…; bullets e0.b0, e0.b1…; projects p0…; education d0…; certifications c0…

export const expId = (i: number) => `e${i}`;
export const bulletId = (e: number, b: number) => `e${e}.b${b}`;
export const projectId = (i: number) => `p${i}`;
export const educationId = (i: number) => `d${i}`;
export const certId = (i: number) => `c${i}`;

/** The profile as the tailoring prompt sees it: every item carries its id. */
export function profileWithIds(profile: Profile) {
  return {
    name: profile.name,
    title: profile.title,
    summary: profile.summary,
    skills: profile.skills,
    languages: profile.languages,
    experience: profile.experience.map((e, i) => ({
      id: expId(i),
      role: e.role,
      company: e.company,
      location: e.location,
      dates: `${e.startDate || "?"} – ${e.endDate || "?"}`,
      bullets: e.achievements.map((text, j) => ({ id: bulletId(i, j), text })),
    })),
    projects: profile.projects.map((p, i) => ({ id: projectId(i), ...p })),
    education: profile.education.map((e, i) => ({ id: educationId(i), ...e })),
    certifications: profile.certifications.map((c, i) => ({ id: certId(i), ...c })),
  };
}

/** Map of bullet id -> { experience index, text }. */
export function bulletIndex(profile: Profile): Map<string, { exp: number; text: string }> {
  const map = new Map<string, { exp: number; text: string }>();
  profile.experience.forEach((e, i) => e.achievements.forEach((text, j) => map.set(bulletId(i, j), { exp: i, text })));
  return map;
}

/**
 * Make Claude's output consistent with the profile: drop unknown ids, keep
 * every role (omitted ones excluded) in the profile's order, keep only
 * source ids that exist.
 */
export function normalizeContent(content: TailoredContent, profile: Profile): TailoredContent {
  const bullets = bulletIndex(profile);
  const byId = <T extends { id: string }>(items: T[]) => new Map(items.map((x) => [x.id, x]));

  const exp = byId(content.experience);
  const experience = profile.experience.map((original, i) => {
    const tailored = exp.get(expId(i));
    if (!tailored) {
      // Not mentioned by Claude: keep the original bullets, excluded.
      return {
        id: expId(i),
        include: false,
        bullets: original.achievements.map((text, j) => ({ text, sourceIds: [bulletId(i, j)] })),
      };
    }
    return {
      id: expId(i),
      include: tailored.include,
      bullets: tailored.bullets
        .map((b) => ({ text: b.text.trim(), sourceIds: [...new Set(b.sourceIds)].filter((s) => bullets.has(s)) }))
        .filter((b) => b.text),
    };
  });

  const proj = byId(content.projects);
  const projectIds = profile.projects.map((_, i) => projectId(i));
  // Claude may reorder projects by relevance; unknown ids are dropped, missing ones appended excluded.
  const projects = [
    ...content.projects.filter((p) => projectIds.includes(p.id)),
    ...projectIds.filter((id) => !proj.has(id)).map((id) => ({ id, include: false, description: profile.projects[Number(id.slice(1))].description })),
  ];

  const keep = <T extends { id: string; include: boolean }>(items: T[], ids: string[]) => {
    const m = byId(items);
    return ids.map((id) => ({ id, include: m.get(id)?.include ?? true }));
  };

  return {
    language: content.language.toLowerCase().slice(0, 2) || "en",
    headline: content.headline.trim(),
    summary: content.summary.trim(),
    skills: [...new Map(content.skills.map((s) => [s.trim().toLowerCase(), s.trim()])).values()].filter(Boolean),
    experience,
    projects,
    education: keep(content.education, profile.education.map((_, i) => educationId(i))),
    certifications: keep(content.certifications, profile.certifications.map((_, i) => certId(i))),
    keywords: content.keywords.map((k) => k.trim()).filter(Boolean),
  };
}
