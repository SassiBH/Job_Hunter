import { z } from "zod";
import { env } from "@/lib/env";
import { searchTerms } from "./query";
import { cleanTags, htmlToText, parseDate } from "./text";
import { SourceFormatError, type JobSource, type NormalizedJob } from "./types";

// SmartRecruiters public Posting API: https://developers.smartrecruiters.com/docs/posting-api
// Companies in SMARTRECRUITERS_COMPANIES (the name in jobs.smartrecruiters.com/<Company>).
// Big employers have thousands of postings, so we search them by title, and
// the list has no descriptions: each kept posting costs one more request.
const API = "https://api.smartrecruiters.com/v1/companies";
const TTL_MS = 6 * 60 * 60 * 1000;
const MAX_TERMS = 3;
const PER_TERM = 10;

const Posting = z.object({
  id: z.string(),
  name: z.string(),
  company: z.object({ name: z.string().optional() }).optional(),
  releasedDate: z.string().nullable().optional(),
  location: z
    .object({ fullLocation: z.string().nullable().optional(), city: z.string().nullable().optional(), country: z.string().nullable().optional(), remote: z.boolean().nullable().optional(), hybrid: z.boolean().nullable().optional() })
    .optional(),
  department: z.object({ label: z.string().optional() }).nullable().optional(),
  function: z.object({ label: z.string().optional() }).nullable().optional(),
  typeOfEmployment: z.object({ label: z.string().optional() }).nullable().optional(),
  experienceLevel: z.object({ label: z.string().optional() }).nullable().optional(),
  postingUrl: z.string().optional(),
  jobAd: z.object({ sections: z.record(z.string(), z.object({ title: z.string().optional(), text: z.string().optional() })) }).optional(),
});

const SECTIONS = ["companyDescription", "jobDescription", "qualifications", "additionalInformation"];

export function mapSmartRecruitersPosting(input: unknown, company: string): NormalizedJob | null {
  const parsed = Posting.safeParse(input);
  if (!parsed.success) return null;
  const job = parsed.data;
  const loc = job.location;
  // "Changsha, , China" -> "Changsha, China"
  const location = (loc?.fullLocation ?? [loc?.city, loc?.country].filter(Boolean).join(", ")).replace(/(,\s*)+/g, ", ").replace(/^, |, $/g, "");
  const sections = job.jobAd?.sections ?? {};
  return {
    source: "smartrecruiters",
    externalId: `${company}:${job.id}`,
    title: job.name.trim(),
    company: job.company?.name?.trim() || company,
    location: location || (loc?.remote ? "Remote" : "Not specified"),
    description: SECTIONS.map((key) => {
      const s = sections[key];
      const text = htmlToText(s?.text ?? "");
      return text && s?.title ? `${s.title}\n${text}` : text;
    })
      .filter(Boolean)
      .join("\n\n"),
    url: job.postingUrl ?? `https://jobs.smartrecruiters.com/${encodeURIComponent(company)}/${job.id}`,
    postedAt: parseDate(job.releasedDate),
    tags: cleanTags([job.department?.label ?? "", job.function?.label ?? "", job.experienceLevel?.label ?? ""]),
    jobTypes: cleanTags([job.typeOfEmployment?.label ?? ""]),
    salaryText: null,
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: null,
    remoteHint: loc?.remote ? true : loc?.remote === false || loc?.hybrid ? false : null,
    visaHint: null,
    raw: { ...job, jobAd: undefined },
  };
}

export const smartrecruiters: JobSource = {
  id: "smartrecruiters",
  name: "SmartRecruiters boards",
  homepage: "https://www.smartrecruiters.com",
  category: "company",
  disabledReason: () => (env.SMARTRECRUITERS_COMPANIES.length ? null : "Add company names to SMARTRECRUITERS_COMPANIES"),
  async fetchJobs(query, ctx) {
    const jobs: NormalizedJob[] = [];
    for (const company of env.SMARTRECRUITERS_COMPANIES) {
      const base = `${API}/${encodeURIComponent(company)}/postings`;
      const ids = new Set<string>();
      try {
        for (const term of searchTerms(query, MAX_TERMS)) {
          const list = await ctx.getJson<{ content?: unknown }>(`${base}?limit=${PER_TERM}&q=${encodeURIComponent(term)}`, { ttlMs: TTL_MS });
          if (!Array.isArray(list?.content)) throw new SourceFormatError("SmartRecruiters", `missing \`content\` array for "${company}"`);
          for (const item of list.content as { id?: unknown }[]) if (typeof item.id === "string") ids.add(item.id);
        }
      } catch (error) {
        if (error instanceof SourceFormatError) throw error;
        // One wrong company name shouldn't fail the others.
        ctx.log(`SmartRecruiters "${company}": ${(error as Error).message}`);
        continue;
      }
      for (const id of ids) {
        try {
          const job = mapSmartRecruitersPosting(await ctx.getJson(`${base}/${encodeURIComponent(id)}`, { ttlMs: TTL_MS }), company);
          if (job) jobs.push(job);
        } catch (error) {
          ctx.log(`SmartRecruiters "${company}" posting ${id}: ${(error as Error).message}`);
        }
      }
    }
    return jobs;
  },
};
