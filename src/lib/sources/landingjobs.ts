import { z } from "zod";
import { cleanTags, htmlToText, parseDate, slugToName } from "./text";
import { SourceFormatError, type JobSource, type NormalizedJob } from "./types";

// https://landing.jobs/api/v1/jobs — European tech jobs (mostly Portugal,
// Spain, Germany, Netherlands), many offering relocation. Paged, no search.
const API_URL = "https://landing.jobs/api/v1/jobs";
const TTL_MS = 6 * 60 * 60 * 1000;
const PAGE_SIZE = 50;
const MAX_PAGES = 4;

const LandingJob = z.object({
  id: z.number(),
  title: z.string(),
  url: z.string(),
  role_description: z.string().nullable().optional(),
  main_requirements: z.string().nullable().optional(),
  nice_to_have: z.string().nullable().optional(),
  perks: z.string().nullable().optional(),
  relocation_paid: z.boolean().nullable().optional(),
  remote: z.boolean().nullable().optional(),
  type: z.string().nullable().optional(),
  tags: z.array(z.string()).nullable().optional(),
  locations: z.array(z.object({ city: z.string().nullable().optional(), country_code: z.string().nullable().optional() })).nullable().optional(),
  currency_code: z.string().nullable().optional(),
  gross_salary_low: z.number().nullable().optional(),
  gross_salary_high: z.number().nullable().optional(),
  published_at: z.string().nullable().optional(),
});

const section = (heading: string, html: string | null | undefined) => {
  const text = htmlToText(html ?? "");
  return text ? `${heading}\n${text}` : "";
};

export function mapLandingJob(input: unknown): NormalizedJob | null {
  const parsed = LandingJob.safeParse(input);
  if (!parsed.success) return null;
  const job = parsed.data;
  const places = (job.locations ?? []).map((l) => [l.city, l.country_code].filter(Boolean).join(", ")).filter(Boolean);
  // No company field: it's in the URL, landing.jobs/at/<company>/<job>.
  const companySlug = job.url.match(/\/at\/([^/]+)\//)?.[1];
  const hasSalary = Boolean(job.gross_salary_low || job.gross_salary_high);
  return {
    source: "landingjobs",
    externalId: String(job.id),
    title: job.title.trim(),
    company: companySlug ? slugToName(companySlug) : "Unknown company",
    location: places.join("; ") || (job.remote ? "Remote" : "Not specified"),
    description: [
      htmlToText(job.role_description ?? ""),
      section("Requirements", job.main_requirements),
      section("Nice to have", job.nice_to_have),
      section("Perks", job.perks),
      // Shown to the classifier and the AI like any sentence in the posting.
      job.relocation_paid ? "Relocation package: the company pays for relocation." : "",
    ]
      .filter(Boolean)
      .join("\n\n"),
    url: job.url,
    postedAt: parseDate(job.published_at),
    tags: cleanTags([...(job.tags ?? []), job.relocation_paid ? "Relocation paid" : ""]),
    jobTypes: cleanTags([job.type ?? ""]),
    salaryText: null,
    salaryMin: job.gross_salary_low ?? null,
    salaryMax: job.gross_salary_high ?? null,
    salaryCurrency: hasSalary ? (job.currency_code ?? null) : null,
    remoteHint: job.remote ?? null,
    visaHint: null,
    raw: { ...job, role_description: undefined, main_requirements: undefined, nice_to_have: undefined, perks: undefined },
  };
}

export const landingjobs: JobSource = {
  id: "landingjobs",
  name: "Landing.jobs",
  homepage: "https://landing.jobs",
  category: "visa",
  disabledReason: () => null,
  async fetchJobs(_query, ctx) {
    const jobs: NormalizedJob[] = [];
    for (let page = 0; page < MAX_PAGES; page++) {
      const url = `${API_URL}?limit=${PAGE_SIZE}&offset=${page * PAGE_SIZE}`;
      const data = await ctx.getJson<unknown>(url, { ttlMs: TTL_MS });
      if (!Array.isArray(data)) throw new SourceFormatError("Landing.jobs", "expected an array of jobs");
      for (const item of data) {
        const job = mapLandingJob(item);
        if (job) jobs.push(job);
      }
      if (data.length < PAGE_SIZE) break;
    }
    return jobs;
  },
};
