import { z } from "zod";
import { cleanTags, htmlToText, parseDate } from "./text";
import { SourceFormatError, type JobSource, type NormalizedJob } from "./types";

// https://www.arbeitnow.com/blog/job-board-api
// Free public API (300 jobs per page, updated hourly); link back to the listing.
// The job objects no longer carry a visa flag, but the `visa_sponsorship=true`
// filter still works, so jobs from that feed get visaHint = true.
const BASE_URL = "https://www.arbeitnow.com/api/job-board-api";
const TTL_MS = 60 * 60 * 1000;
const PAGES = 2;

const ArbeitnowJob = z.object({
  slug: z.string(),
  company_name: z.string(),
  title: z.string(),
  description: z.string().optional(),
  remote: z.boolean().optional(),
  url: z.string(),
  tags: z.array(z.string()).optional(),
  job_types: z.array(z.string()).optional(),
  location: z.string().optional(),
  created_at: z.number().optional(),
});

const Page = z.object({
  data: z.array(z.unknown()),
  links: z.object({ next: z.string().nullable().optional() }).optional(),
});

export function mapArbeitnowJob(input: unknown, visaFeed: boolean): NormalizedJob | null {
  const parsed = ArbeitnowJob.safeParse(input);
  if (!parsed.success) return null;
  const job = parsed.data;
  const { description, ...rest } = job;
  return {
    source: "arbeitnow",
    externalId: job.slug,
    title: job.title.trim(),
    company: job.company_name.trim(),
    location: job.location?.trim() || (job.remote ? "Remote" : "Not specified"),
    description: htmlToText(description ?? ""),
    url: job.url,
    postedAt: parseDate(job.created_at),
    tags: cleanTags(job.tags),
    jobTypes: cleanTags(job.job_types),
    salaryText: null,
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: null,
    remoteHint: job.remote ?? null,
    visaHint: visaFeed ? true : null,
    raw: { ...rest, visa_sponsorship_feed: visaFeed },
  };
}

export const arbeitnow: JobSource = {
  id: "arbeitnow",
  name: "Arbeitnow",
  homepage: "https://www.arbeitnow.com",
  category: "visa",
  disabledReason: () => null,
  async fetchJobs(_query, ctx) {
    const byId = new Map<string, NormalizedJob>();
    let skipped = 0;

    for (const visaFeed of [true, false]) {
      for (let page = 1; page <= PAGES; page++) {
        const url = `${BASE_URL}?page=${page}${visaFeed ? "&visa_sponsorship=true" : ""}`;
        const parsed = Page.safeParse(await ctx.getJson(url, { ttlMs: TTL_MS }));
        if (!parsed.success) throw new SourceFormatError("Arbeitnow", "missing `data` array");
        for (const item of parsed.data.data) {
          const job = mapArbeitnowJob(item, visaFeed);
          if (!job) skipped++;
          // The visa feed runs first, so its visaHint wins for jobs in both feeds.
          else if (!byId.has(job.externalId)) byId.set(job.externalId, job);
        }
        if (!parsed.data.links?.next) break;
      }
    }

    if (skipped) ctx.log(`Arbeitnow: skipped ${skipped} malformed listings`);
    return [...byId.values()];
  },
};
