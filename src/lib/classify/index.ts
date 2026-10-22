import { currentUserId } from "@/lib/auth/context";
import { aiConfigured } from "@/lib/claude/providers";
import { createHash } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { getPreferences } from "@/lib/profile";
import { getSource } from "@/lib/sources/registry";
import type { Reporter, TaskOutcome } from "@/lib/tasks/runner";
import type { Classification, ClassifiableOffer, HomeLocation, TriState } from "./types";
import { classifyVisaRules } from "./visa";
import { classifyVisaWithClaude, visaAiEvidence, type VisaAiResult } from "./visaAi";
import { classifyWorkMode, homeFromPreferences } from "./workMode";

/** Bump when the rules change, so every offer is classified again. */
export const CLASSIFIER_VERSION = 1;

/** Claude visa checks per run, to bound cost. */
export const MAX_CLAUDE_CALLS_PER_RUN = 40;
const CLAUDE_CONCURRENCY = 3;

export function contentHash(offer: ClassifiableOffer): string {
  return createHash("sha256")
    .update([offer.title, offer.location, offer.description].join("\u0000"))
    .digest("hex")
    .slice(0, 16);
}

/** Classification depends on the rules, the listing, and your home location. */
export function fingerprint(offer: ClassifiableOffer, home: HomeLocation): string {
  return [CLASSIFIER_VERSION, contentHash(offer), home.countryCode ?? home.countryText, home.city].join("|");
}

/** Rule-based classification; `visaAi` is a cached Claude answer for this content, if any. */
export function classifyOffer(
  offer: ClassifiableOffer,
  home: HomeLocation,
  visaAi: VisaAiResult | null,
): Classification & { needsClaude: boolean; mentions: string[] } {
  const mode = classifyWorkMode(offer, home);
  const sourceName = getSource(offer.source)?.name ?? offer.source;
  const visa = classifyVisaRules(offer, sourceName);

  let visaLabel: TriState = visa.label;
  const evidence = [...mode.evidence, ...visa.evidence];
  // Claude is only worth asking when the visa question matters: jobs abroad or of unknown location.
  const visaMatters = mode.workMode === "relocation" || mode.workMode === "unknown";
  const needsClaude = visa.ambiguous && visaMatters;

  if (needsClaude && visaAi) {
    visaLabel = visaAi.label;
    evidence.push(visaAiEvidence(visaAi));
  }

  return { ...mode, visaSponsorship: visaLabel, evidence, needsClaude: needsClaude && !visaAi, mentions: visa.mentions };
}

interface ClassifyStats {
  total: number;
  classified: number;
  claudeCalls: number;
  claudeSkipped: number;
  claudeErrors: string[];
}

async function mapLimit<T>(items: T[], limit: number, fn: (item: T) => Promise<void>) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) await fn(items[next++]);
    }),
  );
}

/**
 * Classify every offer whose listing, home location or rules changed since it
 * was last classified. `report` receives progress in [from, to].
 */
export async function classifyStaleOffers(
  report?: Reporter,
  progressRange: [number, number] = [0, 1],
): Promise<ClassifyStats> {
  const prefs = await getPreferences();
  const home = homeFromPreferences(prefs);
  const offers = await db.jobOffer.findMany({
    where: { userId: currentUserId() },
    select: {
      id: true, source: true, title: true, location: true, description: true,
      remoteHint: true, visaHint: true, classifiedWith: true, visaAi: true,
    },
  });
  const stale = offers.filter((o) => o.classifiedWith !== fingerprint(o, home));
  const stats: ClassifyStats = { total: stale.length, classified: 0, claudeCalls: 0, claudeSkipped: 0, claudeErrors: [] };
  const [from, to] = progressRange;
  const canUseClaude = aiConfigured();

  const progress = async () => {
    if (!report || stale.length === 0) return;
    await report({
      progress: from + (to - from) * (stats.classified / stale.length),
      message: `Classifying offers: ${stats.classified} of ${stale.length}`,
    });
  };

  await mapLimit(stale, CLAUDE_CONCURRENCY, async (offer) => {
    const hash = contentHash(offer);
    const cached = offer.visaAi as unknown as VisaAiResult | null;
    let visaAi = cached?.hash === hash ? cached : null;
    let result = classifyOffer(offer, home, visaAi);

    if (result.needsClaude) {
      if (!canUseClaude || stats.claudeCalls >= MAX_CLAUDE_CALLS_PER_RUN) {
        stats.claudeSkipped++;
      } else {
        stats.claudeCalls++;
        try {
          visaAi = await classifyVisaWithClaude(offer, result.mentions, hash);
          result = classifyOffer(offer, home, visaAi);
        } catch (error) {
          stats.claudeErrors.push((error as Error).message);
        }
      }
    }

    // Offers whose Claude check was skipped keep a stale fingerprint, so a later run retries them.
    const done = !result.needsClaude;
    await db.jobOffer.update({
      where: { id: offer.id },
      data: {
        workMode: result.workMode,
        arrangement: result.arrangement,
        country: result.country,
        remoteScope: result.remoteScope,
        remoteRegions: result.remoteRegions,
        remoteEligible: result.remoteEligible,
        visaSponsorship: result.visaSponsorship,
        evidence: result.evidence as unknown as Prisma.InputJsonValue,
        ...(visaAi && visaAi !== cached && { visaAi: visaAi as unknown as Prisma.InputJsonValue }),
        classifiedAt: new Date(),
        classifiedWith: done ? fingerprint(offer, home) : null,
      },
    });
    stats.classified++;
    if (stats.classified % 10 === 0 || stats.classified === stale.length) await progress();
  });

  return stats;
}

export function describeStats(stats: ClassifyStats): string {
  const parts = [`Classified ${stats.classified} offer${stats.classified === 1 ? "" : "s"}`];
  if (stats.claudeCalls) parts.push(`${stats.claudeCalls} checked by Claude`);
  if (stats.claudeSkipped) {
    parts.push(
      aiConfigured()
        ? `${stats.claudeSkipped} ambiguous left for the next run (limit ${MAX_CLAUDE_CALLS_PER_RUN} Claude checks per run)`
        : `${stats.claudeSkipped} ambiguous visa mentions left as unknown (no AI provider configured)`,
    );
  }
  if (stats.claudeErrors.length) parts.push(`${stats.claudeErrors.length} Claude errors: ${stats.claudeErrors[0]}`);
  return `${parts.join("; ")}.`;
}

export async function runClassification(report: Reporter): Promise<TaskOutcome> {
  await report({ progress: 0, message: "Classifying offers…" });
  const stats = await classifyStaleOffers(report);
  return { message: stats.total === 0 ? "All offers are already classified." : describeStats(stats) };
}
