import { z } from "zod";
import { env } from "@/lib/env";
import { cleanTags, htmlToText, parseDate, slugToName } from "./text";
import { SourceFormatError, type JobSource, type NormalizedJob } from "./types";

// Ashby public job boards: https://developers.ashbyhq.com/docs/public-job-posting-api
// One request per company in ASHBY_BOARDS (the slug in jobs.ashbyhq.com/<slug>).
const TTL_MS = 6 * 60 * 60 * 1000;
const BOARD_TIMEOUT_MS = 90_000;

const AshbyJob = z.object({
  id: z.string(),
  title: z.string(),
  jobUrl: z.string(),
  department: z.string().nullable().optional(),
  team: z.string().nullable().optional(),
  employmentType: z.string().nullable().optional(),
  location: z.string().nullable().optional(),
  secondaryLocations: z.array(z.object({ location: z.string() })).nullable().optional(),
  isListed: z.boolean().optional(),
  isRemote: z.boolean().nullable().optional(),
  workplaceType: z.string().nullable().optional(),
  descriptionPlain: z.string().nullable().optional(),
  descriptionHtml: z.string().nullable().optional(),
  publishedAt: z.string().nullable().optional(),
  compensation: z.object({ scrapeableCompensationSalarySummary: z.string().nullable().optional() }).nullable().optional(),
});

const EMPLOYMENT_TYPES: Record<string, string> = {
  FullTime: "Full-time",
  PartTime: "Part-time",
  Intern: "Internship",
  Contract: "Contract",
  Temporary: "Temporary",
};

export function mapAshbyJob(input: unknown, board: string): NormalizedJob | null {
  const parsed = AshbyJob.safeParse(input);
  if (!parsed.success || parsed.data.isListed === false) return null;
  const job = parsed.data;
  const places = [job.location, ...(job.secondaryLocations ?? []).map((l) => l.location)].filter((p): p is string => Boolean(p?.trim()));
  const workplace = job.workplaceType?.toLowerCase();
  return {
    source: "ashby",
    externalId: `${board}:${job.id}`,
    title: job.title.trim(),
    company: slugToName(board),
    location: [...new Set(places.map((p) => p.trim()))].join("; ") || "Not specified",
    description: job.descriptionPlain?.trim() || htmlToText(job.descriptionHtml ?? ""),
    url: job.jobUrl,
    postedAt: parseDate(job.publishedAt),
    tags: cleanTags([job.department ?? "", job.team ?? ""]),
    jobTypes: cleanTags([job.employmentType ? (EMPLOYMENT_TYPES[job.employmentType] ?? job.employmentType) : ""]),
    salaryText: job.compensation?.scrapeableCompensationSalarySummary ?? null,
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: null,
    // An office job that is also open remotely (isRemote) is left to the classifier.
    remoteHint: workplace === "remote" ? true : job.isRemote ? null : workplace ? false : null,
    visaHint: null,
    raw: { ...job, descriptionPlain: undefined, descriptionHtml: undefined },
  };
}

export const ashby: JobSource = {
  id: "ashby",
  name: "Ashby boards",
  homepage: "https://www.ashbyhq.com",
  category: "company",
  disabledReason: () => (env.ASHBY_BOARDS.length ? null : "Add company slugs to ASHBY_BOARDS"),
  async fetchJobs(_query, ctx) {
    const jobs: NormalizedJob[] = [];
    for (const board of env.ASHBY_BOARDS) {
      const url = `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(board)}?includeCompensation=true`;
      let data: { jobs?: unknown };
      try {
        data = await ctx.getJson(url, { ttlMs: TTL_MS, timeoutMs: BOARD_TIMEOUT_MS });
      } catch (error) {
        // One wrong slug shouldn't fail the others.
        ctx.log(`Ashby "${board}": ${(error as Error).message}`);
        continue;
      }
      if (!Array.isArray(data?.jobs)) throw new SourceFormatError("Ashby", `missing \`jobs\` array for "${board}"`);
      for (const item of data.jobs) {
        const job = mapAshbyJob(item, board);
        if (job) jobs.push(job);
      }
    }
    return jobs;
  },
};
