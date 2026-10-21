import { z } from "zod";
import { countryName } from "@/lib/classify/geo";
import { env } from "@/lib/env";
import { combos, searchCountries, searchTerms } from "./query";
import { cleanTags, decodeEntities, htmlToText, parseDate } from "./text";
import { SourceFormatError, type JobSource, type NormalizedJob } from "./types";

// Adzuna search API: https://developer.adzuna.com/docs/search
// Needs ADZUNA_APP_ID and ADZUNA_APP_KEY. Personal job search is a permitted
// use; listings link to Adzuna's redirect_url (attribution). Only a snippet of
// each description is returned. One request per title and country, capped.
const TTL_MS = 6 * 60 * 60 * 1000;
const MAX_TERMS = 3;
const MAX_COUNTRIES = 3;

// Countries Adzuna has job boards for (ISO codes; the API uses lowercase, GB as "gb").
const SUPPORTED = new Set(["GB", "US", "AT", "AU", "BE", "BR", "CA", "CH", "DE", "ES", "FR", "IN", "IT", "MX", "NL", "NZ", "PL", "SG", "ZA"]);
const CURRENCY: Record<string, string> = {
  GB: "GBP", US: "USD", AT: "EUR", AU: "AUD", BE: "EUR", BR: "BRL", CA: "CAD", CH: "CHF", DE: "EUR", ES: "EUR",
  FR: "EUR", IN: "INR", IT: "EUR", MX: "MXN", NL: "EUR", NZ: "NZD", PL: "PLN", SG: "SGD", ZA: "ZAR",
};

const AdzunaJob = z.object({
  id: z.union([z.string(), z.number()]),
  title: z.string(),
  redirect_url: z.string(),
  description: z.string().optional(),
  created: z.string().optional(),
  company: z.object({ display_name: z.string().optional() }).optional(),
  location: z.object({ display_name: z.string().optional(), area: z.array(z.string()).optional() }).optional(),
  salary_min: z.number().optional(),
  salary_max: z.number().optional(),
  salary_is_predicted: z.union([z.string(), z.number(), z.boolean()]).optional(),
  contract_time: z.string().optional(),
  contract_type: z.string().optional(),
  category: z.object({ label: z.string().optional() }).optional(),
});

const LABELS: Record<string, string> = { full_time: "Full-time", part_time: "Part-time", permanent: "Permanent", contract: "Contract" };

export function mapAdzunaJob(input: unknown, country: string): NormalizedJob | null {
  const parsed = AdzunaJob.safeParse(input);
  if (!parsed.success) return null;
  const job = parsed.data;
  const place = job.location?.display_name?.trim() ?? "";
  const name = countryName(country) ?? country;
  // Estimated salaries are Adzuna's prediction, not the employer's figure: don't show them as offered.
  const predicted = job.salary_is_predicted === "1" || job.salary_is_predicted === 1 || job.salary_is_predicted === true;
  return {
    source: "adzuna",
    externalId: `${country}:${job.id}`,
    // Adzuna wraps matched keywords in <strong>.
    title: htmlToText(decodeEntities(job.title)),
    company: job.company?.display_name?.trim() || "Unknown company",
    location: place && !place.includes(name) ? `${place}, ${name}` : place || name,
    description: htmlToText(job.description ?? ""),
    url: job.redirect_url,
    postedAt: parseDate(job.created),
    tags: cleanTags([job.category?.label ?? ""]),
    jobTypes: cleanTags([job.contract_time, job.contract_type].map((t) => (t ? (LABELS[t] ?? t) : ""))),
    salaryText: null,
    salaryMin: predicted ? null : (job.salary_min ?? null),
    salaryMax: predicted ? null : (job.salary_max ?? null),
    salaryCurrency: !predicted && (job.salary_min || job.salary_max) ? (CURRENCY[country] ?? null) : null,
    remoteHint: null,
    visaHint: null,
    raw: { ...job, description: undefined },
  };
}

export const adzuna: JobSource = {
  id: "adzuna",
  name: "Adzuna",
  homepage: "https://www.adzuna.com",
  category: "general",
  disabledReason: () => (env.ADZUNA_APP_ID && env.ADZUNA_APP_KEY ? null : "No ADZUNA_APP_ID / ADZUNA_APP_KEY in .env.local"),
  async fetchJobs(query, ctx) {
    const countries = searchCountries(query, MAX_COUNTRIES, SUPPORTED);
    if (!countries.length) {
      ctx.log("Adzuna: none of your countries has an Adzuna board; set your home or relocation countries");
      return [];
    }
    const byId = new Map<string, NormalizedJob>();
    for (const [term, country] of combos(searchTerms(query, MAX_TERMS), countries)) {
      const cc = country.toLowerCase();
      const params = new URLSearchParams({ what: term, results_per_page: "50", "content-type": "application/json" });
      const url = `https://api.adzuna.com/v1/api/jobs/${cc}/search/1?app_id=${encodeURIComponent(env.ADZUNA_APP_ID!)}&app_key=${encodeURIComponent(env.ADZUNA_APP_KEY!)}&${params}`;
      const data = await ctx.getJson<{ results?: unknown }>(url, { ttlMs: TTL_MS, cacheKey: `adzuna:${cc}:${params}` });
      if (!Array.isArray(data?.results)) throw new SourceFormatError("Adzuna", "missing `results` array");
      for (const item of data.results) {
        const job = mapAdzunaJob(item, country);
        if (job && !byId.has(job.externalId)) byId.set(job.externalId, job);
      }
    }
    return [...byId.values()];
  },
};
