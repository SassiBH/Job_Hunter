import { z } from "zod";
import { cleanTags, htmlToText, parseDate } from "./text";
import { SourceFormatError, type JobSource, type NormalizedJob } from "./types";

// https://remotive.com/api-documentation
// Terms: link back to the Remotive URL and name Remotive as the source;
// call at most ~4 times a day. We fetch the whole feed once and cache it 6h.
const FEED_URL = "https://remotive.com/api/remote-jobs";
const TTL_MS = 6 * 60 * 60 * 1000;

const RemotiveJob = z.object({
  id: z.union([z.number(), z.string()]),
  url: z.string(),
  title: z.string(),
  company_name: z.string(),
  tags: z.array(z.string()).optional(),
  job_type: z.string().optional(),
  publication_date: z.string().optional(),
  candidate_required_location: z.string().optional(),
  salary: z.string().optional(),
  description: z.string().optional(),
});

const JOB_TYPES: Record<string, string> = {
  full_time: "Full-time",
  part_time: "Part-time",
  contract: "Contract",
  freelance: "Freelance",
  internship: "Internship",
};

export function mapRemotiveJob(input: unknown): NormalizedJob | null {
  const parsed = RemotiveJob.safeParse(input);
  if (!parsed.success) return null;
  const job = parsed.data;
  const { description, ...rest } = job;
  return {
    source: "remotive",
    externalId: String(job.id),
    title: job.title.trim(),
    company: job.company_name.trim(),
    location: job.candidate_required_location?.trim() || "Worldwide",
    description: htmlToText(description ?? ""),
    url: job.url,
    postedAt: parseDate(job.publication_date),
    tags: cleanTags(job.tags),
    jobTypes: job.job_type ? [JOB_TYPES[job.job_type] ?? job.job_type] : [],
    salaryText: job.salary?.trim() || null,
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: null,
    remoteHint: true, // Remotive only lists remote jobs
    visaHint: null,
    raw: rest,
  };
}

export const remotive: JobSource = {
  id: "remotive",
  name: "Remotive",
  homepage: "https://remotive.com",
  category: "remote",
  disabledReason: () => null,
  async fetchJobs(_query, ctx) {
    const data = await ctx.getJson<{ jobs?: unknown }>(FEED_URL, { ttlMs: TTL_MS });
    if (!Array.isArray(data?.jobs)) throw new SourceFormatError("Remotive", "missing `jobs` array");
    const jobs = data.jobs.map(mapRemotiveJob);
    const skipped = jobs.filter((j) => j === null).length;
    if (skipped) ctx.log(`Remotive: skipped ${skipped} malformed listings`);
    return jobs.filter((j): j is NormalizedJob => j !== null);
  },
};
