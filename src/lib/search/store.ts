import { currentUserId } from "@/lib/auth/context";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import type { NormalizedJob } from "@/lib/sources/types";
import { dedupKey } from "./normalize";

export interface SourceRef {
  source: string;
  externalId: string;
  url: string;
}

/** Collapse duplicates within one batch, merging hints and source references. */
export function dedupeBatch(jobs: NormalizedJob[]): Map<string, { job: NormalizedJob; refs: SourceRef[] }> {
  const out = new Map<string, { job: NormalizedJob; refs: SourceRef[] }>();
  for (const job of jobs) {
    const key = dedupKey(job);
    const ref = { source: job.source, externalId: job.externalId, url: job.url };
    const existing = out.get(key);
    if (!existing) {
      out.set(key, { job, refs: [ref] });
      continue;
    }
    if (!existing.refs.some((r) => r.source === ref.source && r.externalId === ref.externalId)) {
      existing.refs.push(ref);
    }
    existing.job = mergeHints(existing.job, job);
  }
  return out;
}

/** A positive flag from any source wins; otherwise keep the first known value. */
export function mergeFlag(a: boolean | null, b: boolean | null): boolean | null {
  if (a === true || b === true) return true;
  return a ?? b;
}

function mergeHints(a: NormalizedJob, b: NormalizedJob): NormalizedJob {
  return {
    ...a,
    visaHint: mergeFlag(a.visaHint, b.visaHint),
    remoteHint: mergeFlag(a.remoteHint, b.remoteHint),
    description: a.description.length >= b.description.length ? a.description : b.description,
    postedAt: a.postedAt ?? b.postedAt,
  };
}

function mergeRefs(existing: SourceRef[], incoming: SourceRef[]): SourceRef[] {
  const out = [...existing];
  for (const ref of incoming) {
    if (!out.some((r) => r.source === ref.source && r.externalId === ref.externalId)) out.push(ref);
  }
  return out;
}

/** Fields copied from the listing as-is. */
function contentFields(job: NormalizedJob) {
  return {
    title: job.title,
    company: job.company,
    location: job.location,
    description: job.description,
    url: job.url,
    postedAt: job.postedAt,
    tags: job.tags,
    jobTypes: job.jobTypes,
    salaryText: job.salaryText,
    salaryMin: job.salaryMin,
    salaryMax: job.salaryMax,
    salaryCurrency: job.salaryCurrency,
    raw: (job.raw ?? undefined) as Prisma.InputJsonValue | undefined,
  };
}

export interface StoreResult {
  added: number;
  updated: number;
}

/** Insert new offers and refresh ones already stored (matched by dedupKey). */
export async function storeJobs(jobs: NormalizedJob[]): Promise<StoreResult> {
  const batch = dedupeBatch(jobs);
  const keys = [...batch.keys()];
  const existing = await db.jobOffer.findMany({
    where: { userId: currentUserId(), dedupKey: { in: keys } },
    select: { id: true, dedupKey: true, source: true, sources: true, visaHint: true, remoteHint: true },
  });
  const byKey = new Map(existing.map((e) => [e.dedupKey, e]));
  const now = new Date();
  let added = 0;
  let updated = 0;

  for (const [key, { job, refs }] of batch) {
    const stored = byKey.get(key);
    if (stored) {
      // Listings get edited on the source; refresh content from the original source.
      const fromSameSource = stored.source === job.source;
      await db.jobOffer.update({
        where: { id: stored.id },
        data: {
          ...(fromSameSource && contentFields(job)),
          lastSeenAt: now,
          sources: mergeRefs(stored.sources as unknown as SourceRef[], refs) as unknown as Prisma.InputJsonValue,
          visaHint: mergeFlag(stored.visaHint, job.visaHint),
          remoteHint: mergeFlag(stored.remoteHint, job.remoteHint),
        },
      });
      updated++;
    } else {
      await db.jobOffer.create({
        data: {
          userId: currentUserId(),
          dedupKey: key,
          source: job.source,
          externalId: job.externalId,
          ...contentFields(job),
          remoteHint: job.remoteHint,
          visaHint: job.visaHint,
          sources: refs as unknown as Prisma.InputJsonValue,
          firstSeenAt: now,
          lastSeenAt: now,
        },
      });
      added++;
    }
  }
  return { added, updated };
}
