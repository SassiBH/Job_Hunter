import { z } from "zod";
import { env } from "@/lib/env";
import { cleanTags, htmlToText, parseDate, slugToName } from "./text";
import { SourceFormatError, type JobSource, type NormalizedJob } from "./types";

// Recruitee public careers API: https://docs.recruitee.com/reference/offers
// One request per company in RECRUITEE_BOARDS (the subdomain in <slug>.recruitee.com).
const TTL_MS = 6 * 60 * 60 * 1000;
const BOARD_TIMEOUT_MS = 90_000;

const RecruiteeOffer = z.object({
  id: z.number(),
  title: z.string(),
  careers_url: z.string(),
  company_name: z.string().nullable().optional(),
  location: z.string().nullable().optional(),
  country: z.string().nullable().optional(),
  remote: z.boolean().nullable().optional(),
  hybrid: z.boolean().nullable().optional(),
  description: z.string().nullable().optional(),
  requirements: z.string().nullable().optional(),
  department: z.string().nullable().optional(),
  employment_type_code: z.string().nullable().optional(),
  tags: z.array(z.string()).nullable().optional(),
  published_at: z.string().nullable().optional(),
  salary: z
    .object({ min: z.coerce.number().nullable().optional(), max: z.coerce.number().nullable().optional(), currency: z.string().nullable().optional(), period: z.string().nullable().optional() })
    .nullable()
    .optional(),
});

export function mapRecruiteeOffer(input: unknown, board: string): NormalizedJob | null {
  const parsed = RecruiteeOffer.safeParse(input);
  if (!parsed.success) return null;
  const job = parsed.data;
  const requirements = htmlToText(job.requirements ?? "");
  // Min/max are kept for yearly salaries only, so they compare with other sources.
  const yearly = /year|annual/i.test(job.salary?.period ?? "") && Boolean(job.salary?.min || job.salary?.max);
  return {
    source: "recruitee",
    externalId: `${board}:${job.id}`,
    title: job.title.trim(),
    company: job.company_name?.trim() || slugToName(board),
    location: job.location?.trim() || job.country?.trim() || (job.remote ? "Remote" : "Not specified"),
    description: [htmlToText(job.description ?? ""), requirements && `Requirements\n${requirements}`].filter(Boolean).join("\n\n"),
    url: job.careers_url,
    // "2026-10-15 09:31:36 UTC"
    postedAt: parseDate(job.published_at?.replace(" UTC", "Z").replace(" ", "T")),
    tags: cleanTags([job.department ?? "", ...(job.tags ?? [])]),
    // "fulltime_permanent" -> "fulltime permanent"
    jobTypes: cleanTags([job.employment_type_code?.replace(/_/g, " ") ?? ""]),
    salaryText: null,
    salaryMin: yearly ? (job.salary?.min ?? null) : null,
    salaryMax: yearly ? (job.salary?.max ?? null) : null,
    salaryCurrency: yearly ? (job.salary?.currency ?? null) : null,
    remoteHint: job.remote ? true : job.remote === false || job.hybrid ? false : null,
    visaHint: null,
    raw: { ...job, description: undefined, requirements: undefined },
  };
}

export const recruitee: JobSource = {
  id: "recruitee",
  name: "Recruitee boards",
  homepage: "https://recruitee.com",
  category: "company",
  disabledReason: () => (env.RECRUITEE_BOARDS.length ? null : "Add company slugs to RECRUITEE_BOARDS"),
  async fetchJobs(_query, ctx) {
    const jobs: NormalizedJob[] = [];
    for (const board of env.RECRUITEE_BOARDS) {
      const url = `https://${encodeURIComponent(board)}.recruitee.com/api/offers/`;
      let data: { offers?: unknown };
      try {
        data = await ctx.getJson(url, { ttlMs: TTL_MS, timeoutMs: BOARD_TIMEOUT_MS });
      } catch (error) {
        // One wrong slug shouldn't fail the others.
        ctx.log(`Recruitee "${board}": ${(error as Error).message}`);
        continue;
      }
      if (!Array.isArray(data?.offers)) throw new SourceFormatError("Recruitee", `missing \`offers\` array for "${board}"`);
      for (const item of data.offers) {
        const job = mapRecruiteeOffer(item, board);
        if (job) jobs.push(job);
      }
    }
    return jobs;
  },
};
