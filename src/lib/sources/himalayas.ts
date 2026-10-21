import { z } from "zod";
import { searchTerms } from "./query";
import { cleanTags, htmlToText, parseDate } from "./text";
import { SourceFormatError, type JobSource, type NormalizedJob } from "./types";

// https://himalayas.app/jobs/api — remote jobs. The full feed has 100k+ jobs,
// so we use the search endpoint, one request per target title. Link back to
// the listing.
const SEARCH_URL = "https://himalayas.app/jobs/api/search";
const TTL_MS = 6 * 60 * 60 * 1000;
const MAX_TERMS = 3;
// The search endpoint returns at most 20 results per request.
const PER_TERM = 20;

const HimalayasJob = z.object({
  guid: z.string(),
  title: z.string(),
  companyName: z.string(),
  applicationLink: z.string().optional(),
  description: z.string().optional(),
  excerpt: z.string().optional(),
  employmentType: z.string().nullable().optional(),
  minSalary: z.number().nullable().optional(),
  maxSalary: z.number().nullable().optional(),
  currency: z.string().nullable().optional(),
  seniority: z.array(z.string()).optional(),
  categories: z.array(z.string()).optional(),
  locationRestrictions: z.array(z.string()).optional(),
  timezoneRestrictions: z.array(z.number()).optional(),
  pubDate: z.number().optional(),
});

/** Time zone offsets as "UTC+5.5", so the classifier can read them. */
function zoneText(offsets: number[]): string {
  return offsets.map((o) => `UTC${o >= 0 ? "+" : "-"}${Math.abs(o)}`).join(", ");
}

export function mapHimalayasJob(input: unknown): NormalizedJob | null {
  const parsed = HimalayasJob.safeParse(input);
  if (!parsed.success) return null;
  const job = parsed.data;
  const places = job.locationRestrictions ?? [];
  const zones = job.timezoneRestrictions ?? [];
  const location = [places.join(", "), places.length ? "" : zoneText(zones)].filter(Boolean).join(", ") || "Worldwide";
  return {
    source: "himalayas",
    externalId: job.guid,
    title: job.title.trim(),
    company: job.companyName.trim(),
    location,
    description: htmlToText(job.description ?? job.excerpt ?? ""),
    url: job.applicationLink || job.guid,
    postedAt: parseDate(job.pubDate),
    tags: cleanTags([...(job.seniority ?? []), ...(job.categories ?? []).map((c) => c.replace(/-/g, " "))]),
    jobTypes: cleanTags([job.employmentType ?? ""]),
    salaryText: null,
    salaryMin: job.minSalary ?? null,
    salaryMax: job.maxSalary ?? null,
    salaryCurrency: job.minSalary || job.maxSalary ? (job.currency ?? null) : null,
    remoteHint: true, // Himalayas only lists remote jobs
    visaHint: null,
    raw: { ...job, description: undefined },
  };
}

export const himalayas: JobSource = {
  id: "himalayas",
  name: "Himalayas",
  homepage: "https://himalayas.app",
  category: "remote",
  disabledReason: () => null,
  async fetchJobs(query, ctx) {
    const byId = new Map<string, NormalizedJob>();
    for (const term of searchTerms(query, MAX_TERMS)) {
      const url = `${SEARCH_URL}?q=${encodeURIComponent(term)}&limit=${PER_TERM}`;
      const data = await ctx.getJson<{ jobs?: unknown }>(url, { ttlMs: TTL_MS });
      if (!Array.isArray(data?.jobs)) throw new SourceFormatError("Himalayas", "missing `jobs` array");
      for (const item of data.jobs) {
        const job = mapHimalayasJob(item);
        if (job && !byId.has(job.externalId)) byId.set(job.externalId, job);
      }
    }
    return [...byId.values()];
  },
};
