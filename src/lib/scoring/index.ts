import { currentUserId } from "@/lib/auth/context";
import { db } from "@/lib/db";
import { getPreferences, getProfile } from "@/lib/profile";
import { bm25, normalizeScores } from "./bm25";
import { offerTokens, profileQuery } from "./profile";
import { techFit } from "./skills";

// Matching is free and local: a BM25 keyword score per offer (below), weighted
// by how well its technologies fit yours, and the skills you share with it
// (./skills.ts). No AI calls, so no quota is used.

/** Free BM25 relevance for every offer, stored as prefilterScore (0-100). */
export async function updatePrefilterScores(): Promise<number> {
  const stored = await getProfile();
  if (!stored) return 0;
  const prefs = await getPreferences();
  const query = profileQuery(stored.profile, prefs);
  const offers = await db.jobOffer.findMany({
    where: { userId: currentUserId() },
    select: { id: true, title: true, tags: true, description: true },
  });
  // BM25 only adds points, so "Développeur Java React" would rank high for a
  // React developer; the tech fit pulls down jobs built on a stack you don't use.
  const skills = [...stored.profile.skills.hard, ...stored.profile.projects.flatMap((p) => p.technologies)];
  const keyword = bm25(offers.map((o) => offerTokens({ ...o, tags: o.tags as string[] })), query);
  const scores = normalizeScores(keyword.map((s, i) => s * techFit(skills, offers[i]).factor));
  await db.$transaction(
    offers.map((o, i) => db.jobOffer.update({ where: { id: o.id }, data: { prefilterScore: scores[i] } })),
  );
  return offers.length;
}

// The profile page saves the profile and the preferences at once; coalesce
// those into one recompute per user instead of two racing transactions.
// The timer callback keeps the user's request context.
const globalForScoring = globalThis as unknown as { prefilterTimers?: Map<string, ReturnType<typeof setTimeout>> };
const prefilterTimers = (globalForScoring.prefilterTimers ??= new Map());

export function schedulePrefilterUpdate(delayMs = 1000) {
  const userId = currentUserId();
  clearTimeout(prefilterTimers.get(userId));
  prefilterTimers.set(
    userId,
    setTimeout(() => {
      prefilterTimers.delete(userId);
      updatePrefilterScores().catch((error) => console.error("Keyword ranking failed", error));
    }, delayMs),
  );
}
