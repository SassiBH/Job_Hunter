import { z } from "zod";
import { countryName } from "@/lib/classify/geo";
import { env } from "@/lib/env";
import { combos, searchCountries, searchTerms } from "./query";
import { cleanTags, parseDate } from "./text";
import { SourceFormatError, type JobSource, type NormalizedJob } from "./types";

// JSearch via RapidAPI: GET https://jsearch.p.rapidapi.com/search?query=…
// with X-RapidAPI-Key / X-RapidAPI-Host headers; returns {"data": [...]}.
// Needs RAPIDAPI_KEY. The free plan has a small monthly quota, so requests are
// capped harder than other sources and cached for 12 h. Not verified against a
// live key: fields are parsed defensively.
const HOST = "jsearch.p.rapidapi.com";
const TTL_MS = 12 * 60 * 60 * 1000;
const MAX_TERMS = 2;
const MAX_COUNTRIES = 2;

const JSearchJob = z.object({
  job_id: z.string(),
  job_title: z.string(),
  employer_name: z.string().nullable().optional(),
  job_apply_link: z.string().nullable().optional(),
  job_google_link: z.string().nullable().optional(),
  job_description: z.string().nullable().optional(),
  job_is_remote: z.boolean().nullable().optional(),
  job_city: z.string().nullable().optional(),
  job_state: z.string().nullable().optional(),
  job_country: z.string().nullable().optional(),
  job_location: z.string().nullable().optional(),
  job_posted_at_datetime_utc: z.string().nullable().optional(),
  job_min_salary: z.number().nullable().optional(),
  job_max_salary: z.number().nullable().optional(),
  job_salary_currency: z.string().nullable().optional(),
  job_salary_period: z.string().nullable().optional(),
  job_employment_type: z.string().nullable().optional(),
  job_publisher: z.string().nullable().optional(),
});

export function mapJSearchJob(input: unknown): NormalizedJob | null {
  const parsed = JSearchJob.safeParse(input);
  if (!parsed.success) return null;
  const job = parsed.data;
  const url = job.job_apply_link || job.job_google_link;
  if (!url) return null;
  const country = countryName(job.job_country ?? null);
  const location =
    job.job_location?.trim() ||
    [job.job_city, job.job_state, country].filter(Boolean).join(", ") ||
    (job.job_is_remote ? "Remote" : "Not specified");
  // Only yearly salaries are comparable with the profile's minimum.
  const yearly = !job.job_salary_period || /year/i.test(job.job_salary_period);
  return {
    source: "jsearch",
    externalId: job.job_id,
    title: job.job_title.trim(),
    company: job.employer_name?.trim() || "Unknown company",
    location,
    description: (job.job_description ?? "").trim(),
    url,
    postedAt: parseDate(job.job_posted_at_datetime_utc ?? undefined),
    tags: cleanTags([job.job_publisher ?? ""]),
    jobTypes: cleanTags([job.job_employment_type ?? ""]),
    salaryText: !yearly && (job.job_min_salary || job.job_max_salary)
      ? `${job.job_min_salary ?? ""}–${job.job_max_salary ?? ""} ${job.job_salary_currency ?? ""} per ${job.job_salary_period?.toLowerCase()}`.trim()
      : null,
    salaryMin: yearly ? (job.job_min_salary ?? null) : null,
    salaryMax: yearly ? (job.job_max_salary ?? null) : null,
    salaryCurrency: yearly && (job.job_min_salary || job.job_max_salary) ? (job.job_salary_currency ?? null) : null,
    remoteHint: job.job_is_remote ?? null,
    visaHint: null,
    raw: { ...job, job_description: undefined },
  };
}

export const jsearch: JobSource = {
  id: "jsearch",
  name: "JSearch",
  homepage: "https://rapidapi.com/letscrape-6bRBa3QguO5/api/jsearch",
  category: "general",
  disabledReason: () => (env.RAPIDAPI_KEY ? null : "No RAPIDAPI_KEY in .env.local"),
  async fetchJobs(query, ctx) {
    const countries = searchCountries(query, MAX_COUNTRIES);
    // Without a country, search remote jobs only.
    const places: (string | null)[] = countries.length ? countries : [null];
    const byId = new Map<string, NormalizedJob>();
    for (const [term, country] of combos(searchTerms(query, MAX_TERMS), places)) {
      const params = new URLSearchParams({ query: country ? `${term} in ${countryName(country)}` : term, page: "1", num_pages: "1", date_posted: "month" });
      if (country) params.set("country", country.toLowerCase());
      else params.set("work_from_home", "true");
      const data = await ctx.getJson<{ data?: unknown }>(`https://${HOST}/search?${params}`, {
        ttlMs: TTL_MS,
        headers: { "X-RapidAPI-Key": env.RAPIDAPI_KEY!, "X-RapidAPI-Host": HOST },
      });
      if (!Array.isArray(data?.data)) throw new SourceFormatError("JSearch", "missing `data` array");
      for (const item of data.data) {
        const job = mapJSearchJob(item);
        if (job && !byId.has(job.externalId)) byId.set(job.externalId, job);
      }
    }
    return [...byId.values()];
  },
};
