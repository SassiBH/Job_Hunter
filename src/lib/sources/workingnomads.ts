import { z } from "zod";
import { cleanTags, htmlToText, parseDate } from "./text";
import { SourceFormatError, type JobSource, type NormalizedJob } from "./types";

// https://www.workingnomads.com/api/exposed_jobs/ — the latest remote jobs as
// one JSON feed (no search). Link back to the listing.
const FEED_URL = "https://www.workingnomads.com/api/exposed_jobs/";
const TTL_MS = 3 * 60 * 60 * 1000;

const NomadsJob = z.object({
  url: z.string(),
  title: z.string(),
  description: z.string().optional(),
  company_name: z.string().optional(),
  category_name: z.string().optional(),
  tags: z.string().optional(),
  location: z.string().optional(),
  pub_date: z.string().optional(),
});

export function mapWorkingNomadsJob(input: unknown): NormalizedJob | null {
  const parsed = NomadsJob.safeParse(input);
  if (!parsed.success) return null;
  const job = parsed.data;
  return {
    source: "workingnomads",
    // The listing URL is the only stable id: .../job/go/<id>/
    externalId: job.url.match(/\/(\d+)\/?$/)?.[1] ?? job.url,
    title: htmlToText(job.title),
    company: htmlToText(job.company_name ?? "") || "Unknown company",
    location: job.location?.trim() || "Anywhere",
    description: htmlToText(job.description ?? ""),
    url: job.url,
    postedAt: parseDate(job.pub_date),
    tags: cleanTags([job.category_name ?? "", ...(job.tags ?? "").split(",")]),
    jobTypes: [],
    salaryText: null,
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: null,
    remoteHint: true, // Working Nomads only lists remote jobs
    visaHint: null,
    raw: { ...job, description: undefined },
  };
}

export const workingnomads: JobSource = {
  id: "workingnomads",
  name: "Working Nomads",
  homepage: "https://www.workingnomads.com",
  category: "remote",
  disabledReason: () => null,
  async fetchJobs(_query, ctx) {
    const data = await ctx.getJson<unknown>(FEED_URL, { ttlMs: TTL_MS });
    if (!Array.isArray(data)) throw new SourceFormatError("Working Nomads", "expected an array of jobs");
    return data.map(mapWorkingNomadsJob).filter((j): j is NormalizedJob => j !== null);
  },
};
