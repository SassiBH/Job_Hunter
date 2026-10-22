import { currentUserId } from "@/lib/auth/context";
import { contentHash } from "@/lib/classify";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { providerModel, requireAi } from "@/lib/claude/providers";
import { estimateCostUsd } from "@/lib/claude/pricing";
import { getPreferences, getProfile } from "@/lib/profile";
import type { Reporter, TaskOutcome } from "@/lib/tasks/runner";
import { bm25, normalizeScores } from "./bm25";
import { MAX_DESCRIPTION_CHARS, scoreWithClaude } from "./claude";
import { offerTokens, profileForPrompt, profileHash, profileQuery } from "./profile";

const CLAUDE_CONCURRENCY = 3;

export class ScoringSetupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ScoringSetupError";
  }
}

async function loadProfile() {
  const [stored, prefs] = await Promise.all([getProfile(), getPreferences()]);
  if (!stored || (!stored.profile.skills.hard.length && !stored.profile.experience.length)) {
    throw new ScoringSetupError("Add your skills and experience on the Profile page before scoring.");
  }
  return { profile: stored.profile, prefs, hash: profileHash(stored.profile, prefs) };
}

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
  const scores = normalizeScores(
    bm25(offers.map((o) => offerTokens({ ...o, tags: o.tags as string[] })), query),
  );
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

/**
 * Offers worth a Claude score: best keyword match first, skipping ones you
 * can't apply to and ones already scored for this profile and listing.
 */
export async function selectCandidates(limit: number, currentProfileHash: string) {
  const offers = await db.jobOffer.findMany({
    where: {
      userId: currentUserId(),
      NOT: [
        { workMode: "remote", remoteEligible: "no" },
        { workMode: "relocation", visaSponsorship: "no" },
      ],
    },
    orderBy: [{ prefilterScore: { sort: "desc", nulls: "last" } }, { postedAt: { sort: "desc", nulls: "last" } }],
    include: { match: { select: { profileHash: true, offerHash: true } } },
  });
  return offers
    .filter((o) => !o.match || o.match.profileHash !== currentProfileHash || o.match.offerHash !== contentHash(o))
    .slice(0, limit);
}

export interface ScoreEstimate {
  candidates: number;
  alreadyScored: number;
  estimatedCostUsd: number;
  model: string;
  limit: number;
}

// Rough token estimates: ~4 characters per token, ~700 output tokens per score
// (including low-effort thinking). Shown to the user as an estimate only.
const CHARS_PER_TOKEN = 4;
const PROMPT_OVERHEAD_TOKENS = 600;
const OUTPUT_TOKENS = 700;

export async function estimateScoring(limit = env.SCORE_TOP_N): Promise<ScoreEstimate> {
  const { profile, prefs, hash } = await loadProfile();
  const candidates = await selectCandidates(limit, hash);
  const alreadyScored = await db.matchScore.count({ where: { profileHash: hash, offer: { userId: currentUserId() } } });
  const systemTokens = PROMPT_OVERHEAD_TOKENS + profileForPrompt(profile, prefs).length / CHARS_PER_TOKEN;
  let cost = 0;
  candidates.forEach((offer, i) => {
    const offerTokens = Math.min(offer.description.length, MAX_DESCRIPTION_CHARS) / CHARS_PER_TOKEN + 100;
    // Gemini (free tier) and Ollama (local) cost nothing.
    if (env.AI_PROVIDER !== "anthropic") return;
    cost += estimateCostUsd(env.ANTHROPIC_MODEL, {
      inputTokens: offerTokens,
      outputTokens: OUTPUT_TOKENS,
      // First call writes the cached profile, the rest read it.
      cacheWriteTokens: i === 0 ? systemTokens : 0,
      cacheReadTokens: i === 0 ? 0 : systemTokens,
    });
  });
  return {
    candidates: candidates.length,
    alreadyScored,
    estimatedCostUsd: Math.round(cost * 10000) / 10000,
    model: providerModel(),
    limit,
  };
}

async function mapLimit<T>(items: T[], limit: number, fn: (item: T, index: number) => Promise<void>) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        await fn(items[i], i);
      }
    }),
  );
}

export async function runScoring(report: Reporter, limit = env.SCORE_TOP_N): Promise<TaskOutcome> {
  requireAi();
  const { profile, prefs, hash } = await loadProfile();
  await report({ progress: 0, message: "Ranking offers by keyword match…" });
  await updatePrefilterScores();
  const candidates = await selectCandidates(limit, hash);
  if (candidates.length === 0) return { message: "Every eligible offer is already scored for your current profile." };

  const profileText = profileForPrompt(profile, prefs);
  let done = 0;
  let fatal: Error | null = null;
  const errors: string[] = [];
  await report({ progress: 0.05, message: `Scoring ${candidates.length} offers with Claude…` });

  // Score the first offer alone so it writes the profile to the prompt cache
  // before the parallel calls start reading it.
  const runOne = async (offer: (typeof candidates)[number]) => {
    if (fatal) return;
    try {
      const result = await scoreWithClaude({ ...offer, tags: offer.tags as string[], jobTypes: offer.jobTypes as string[] }, profileText);
      const data = {
        score: result.score,
        matchedSkills: result.matchedSkills,
        missingSkills: result.missingSkills,
        explanation: result.explanation,
        model: providerModel(),
        profileHash: hash,
        offerHash: contentHash(offer),
        createdAt: new Date(),
      };
      await db.$transaction([
        db.matchScore.upsert({ where: { offerId: offer.id }, create: { offerId: offer.id, ...data }, update: data }),
        db.jobOffer.update({ where: { id: offer.id }, data: { matchScore: result.score } }),
      ]);
    } catch (error) {
      errors.push(`${offer.title}: ${(error as Error).message}`);
      // An invalid key, missing model access or rate limit affects every call: stop.
      const status = (error as { status?: number }).status;
      if (status === 401 || status === 403 || status === 429) fatal = error as Error;
    }
    done++;
    await report({
      progress: 0.05 + 0.95 * (done / candidates.length),
      message: `Scored ${done} of ${candidates.length} offers`,
    });
  };

  await runOne(candidates[0]);
  await mapLimit(candidates.slice(1), CLAUDE_CONCURRENCY, runOne);

  const scored = done - errors.length;
  if (scored === 0) throw new Error(`Scoring failed: ${errors[0]}`);
  const stoppedEarly = fatal ? ` Stopped early: ${(fatal as Error).message}` : "";
  return {
    message:
      `Scored ${scored} offer${scored === 1 ? "" : "s"} with Claude` +
      (errors.length ? `; ${errors.length} failed (${errors[0]})` : "") +
      `.${stoppedEarly} See the Usage page for the actual cost.`,
  };
}
