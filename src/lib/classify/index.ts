import { currentUserId } from "@/lib/auth/context";
import { createHash } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { getPreferences } from "@/lib/profile";
import { getSource } from "@/lib/sources/registry";
import type { Reporter, TaskOutcome } from "@/lib/tasks/runner";
import type { Classification, ClassifiableOffer, HomeLocation } from "./types";
import { classifyVisaRules } from "./visa";
import { classifyWorkMode, homeFromPreferences } from "./workMode";

/** Bump when the rules change, so every offer is classified again. */
export const CLASSIFIER_VERSION = 2;

const BATCH_SIZE = 100;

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

/**
 * Rule-based classification, no AI: unclear visa mentions stay "unknown" (the
 * job page shows the sentences so you can judge), which keeps the free AI quota
 * for your resume, letters and tailored resumes.
 */
export function classifyOffer(offer: ClassifiableOffer, home: HomeLocation): Classification {
  const mode = classifyWorkMode(offer, home);
  const sourceName = getSource(offer.source)?.name ?? offer.source;
  const visa = classifyVisaRules(offer, sourceName);
  return { ...mode, visaSponsorship: visa.label, evidence: [...mode.evidence, ...visa.evidence] };
}

interface ClassifyStats {
  total: number;
  classified: number;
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
      remoteHint: true, visaHint: true, classifiedWith: true,
    },
  });
  const stale = offers.filter((o) => o.classifiedWith !== fingerprint(o, home));
  const stats: ClassifyStats = { total: stale.length, classified: 0 };
  const [from, to] = progressRange;

  // Rules are instant; write the results in batches.
  for (let i = 0; i < stale.length; i += BATCH_SIZE) {
    const batch = stale.slice(i, i + BATCH_SIZE);
    await db.$transaction(
      batch.map((offer) => {
        const result = classifyOffer(offer, home);
        return db.jobOffer.update({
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
            classifiedAt: new Date(),
            classifiedWith: fingerprint(offer, home),
          },
        });
      }),
    );
    stats.classified += batch.length;
    await report?.({
      progress: from + (to - from) * (stats.classified / stale.length),
      message: `Classifying offers: ${stats.classified} of ${stale.length}`,
    });
  }

  return stats;
}

export function describeStats(stats: ClassifyStats): string {
  return `Classified ${stats.classified} offer${stats.classified === 1 ? "" : "s"}.`;
}

export async function runClassification(report: Reporter): Promise<TaskOutcome> {
  await report({ progress: 0, message: "Classifying offers…" });
  const stats = await classifyStaleOffers(report);
  return { message: stats.total === 0 ? "All offers are already classified." : describeStats(stats) };
}
