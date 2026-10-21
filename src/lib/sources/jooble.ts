import { z } from "zod";
import { countryName } from "@/lib/classify/geo";
import { env } from "@/lib/env";
import { combos, searchCountries, searchTerms } from "./query";
import { cleanTags, decodeEntities, htmlToText, parseDate } from "./text";
import { SourceFormatError, type JobSource, type NormalizedJob } from "./types";

// Jooble REST API (https://jooble.org/api/about): POST https://jooble.org/api/<key>
// with {"keywords", "location"}; returns {"totalCount", "jobs": [...]}.
// Needs JOOBLE_API_KEY. Not verified against a live key: fields are parsed
// defensively and a changed format is reported clearly.
const TTL_MS = 6 * 60 * 60 * 1000;
const MAX_TERMS = 3;
const MAX_COUNTRIES = 3;

const JoobleJob = z.object({
  id: z.union([z.string(), z.number()]).optional(),
  title: z.string(),
  link: z.string(),
  company: z.string().nullable().optional(),
  location: z.string().nullable().optional(),
  snippet: z.string().nullable().optional(),
  salary: z.string().nullable().optional(),
  type: z.string().nullable().optional(),
  source: z.string().nullable().optional(),
  updated: z.string().nullable().optional(),
});

export function mapJoobleJob(input: unknown, country: string): NormalizedJob | null {
  const parsed = JoobleJob.safeParse(input);
  if (!parsed.success) return null;
  const job = parsed.data;
  const name = countryName(country) ?? country;
  const place = job.location?.trim() ?? "";
  return {
    source: "jooble",
    externalId: String(job.id ?? job.link),
    title: htmlToText(decodeEntities(job.title)),
    company: job.company?.trim() || "Unknown company",
    location: place && !place.includes(name) ? `${place}, ${name}` : place || name,
    description: htmlToText(job.snippet ?? ""),
    url: job.link,
    postedAt: parseDate(job.updated ?? undefined),
    tags: cleanTags([job.source ?? ""]),
    jobTypes: cleanTags([job.type ?? ""]),
    salaryText: job.salary?.trim() || null,
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: null,
    remoteHint: null,
    visaHint: null,
    raw: { ...job, snippet: undefined },
  };
}

export const jooble: JobSource = {
  id: "jooble",
  name: "Jooble",
  homepage: "https://jooble.org",
  category: "general",
  disabledReason: () => (env.JOOBLE_API_KEY ? null : "No JOOBLE_API_KEY in .env.local"),
  async fetchJobs(query, ctx) {
    const countries = searchCountries(query, MAX_COUNTRIES);
    if (!countries.length) {
      ctx.log("Jooble: set your home or relocation countries to search by location");
      return [];
    }
    const byId = new Map<string, NormalizedJob>();
    for (const [term, country] of combos(searchTerms(query, MAX_TERMS), countries)) {
      const body = { keywords: term, location: countryName(country) ?? country };
      const data = await ctx.getJson<{ jobs?: unknown }>(`https://jooble.org/api/${encodeURIComponent(env.JOOBLE_API_KEY!)}`, {
        ttlMs: TTL_MS,
        body,
        cacheKey: `jooble:${JSON.stringify(body)}`,
      });
      if (!Array.isArray(data?.jobs)) throw new SourceFormatError("Jooble", "missing `jobs` array");
      for (const item of data.jobs) {
        const job = mapJoobleJob(item, country);
        if (job && !byId.has(job.externalId)) byId.set(job.externalId, job);
      }
    }
    return [...byId.values()];
  },
};
