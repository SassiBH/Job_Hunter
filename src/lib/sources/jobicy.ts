import { z } from "zod";
import { searchTerms } from "./query";
import { cleanTags, htmlToText, parseDate } from "./text";
import { SourceFormatError, type JobSource, type NormalizedJob } from "./types";

// https://jobi.cy/apidocs — remote jobs. Jobicy asks that each job is
// credited with a link to the listing, and that applying goes to that URL.
const API_URL = "https://jobicy.com/api/v2/remote-jobs";
const TTL_MS = 6 * 60 * 60 * 1000;
const MAX_TERMS = 3;
const PER_TERM = 50;

const JobicyJob = z.object({
  id: z.union([z.number(), z.string()]),
  url: z.string(),
  jobTitle: z.string(),
  companyName: z.string(),
  jobIndustry: z.array(z.string()).optional(),
  jobType: z.array(z.string()).optional(),
  jobGeo: z.string().optional(),
  jobLevel: z.string().optional(),
  jobExcerpt: z.string().optional(),
  jobDescription: z.string().optional(),
  pubDate: z.string().optional(),
  salaryMin: z.coerce.number().optional(),
  salaryMax: z.coerce.number().optional(),
  salaryCurrency: z.string().optional(),
  salaryPeriod: z.string().optional(),
});

export function mapJobicyJob(input: unknown): NormalizedJob | null {
  const parsed = JobicyJob.safeParse(input);
  if (!parsed.success) return null;
  const job = parsed.data;
  const hasSalary = Boolean(job.salaryMin || job.salaryMax);
  return {
    source: "jobicy",
    externalId: String(job.id),
    title: htmlToText(job.jobTitle),
    company: htmlToText(job.companyName),
    // "Anywhere" means worldwide; otherwise a country or region list.
    location: job.jobGeo?.trim() || "Anywhere",
    description: htmlToText(job.jobDescription || job.jobExcerpt || ""),
    url: job.url,
    postedAt: parseDate(job.pubDate),
    tags: cleanTags([...(job.jobIndustry ?? []).map(htmlToText), job.jobLevel && job.jobLevel !== "Any" ? job.jobLevel : ""]),
    jobTypes: cleanTags(job.jobType ?? []),
    // Min/max are kept for yearly salaries only, so they compare with other sources.
    salaryText: hasSalary && job.salaryPeriod && job.salaryPeriod !== "yearly" ? `${job.salaryMin ?? ""}–${job.salaryMax ?? ""} ${job.salaryCurrency ?? ""} per ${job.salaryPeriod.replace(/ly$/, "")}`.trim() : null,
    salaryMin: job.salaryPeriod === "yearly" ? job.salaryMin || null : null,
    salaryMax: job.salaryPeriod === "yearly" ? job.salaryMax || null : null,
    salaryCurrency: hasSalary ? (job.salaryCurrency ?? null) : null,
    remoteHint: true, // Jobicy only lists remote jobs
    visaHint: null,
    raw: { ...job, jobDescription: undefined },
  };
}

export const jobicy: JobSource = {
  id: "jobicy",
  name: "Jobicy",
  homepage: "https://jobicy.com",
  category: "remote",
  disabledReason: () => null,
  async fetchJobs(query, ctx) {
    const byId = new Map<string, NormalizedJob>();
    for (const term of searchTerms(query, MAX_TERMS)) {
      const url = `${API_URL}?count=${PER_TERM}&tag=${encodeURIComponent(term)}`;
      const data = await ctx.getJson<{ jobs?: unknown }>(url, { ttlMs: TTL_MS });
      if (!Array.isArray(data?.jobs)) throw new SourceFormatError("Jobicy", "missing `jobs` array");
      for (const item of data.jobs) {
        const job = mapJobicyJob(item);
        if (job && !byId.has(job.externalId)) byId.set(job.externalId, job);
      }
    }
    return [...byId.values()];
  },
};
