import { z } from "zod";
import { env } from "@/lib/env";
import { htmlToText, parseDate } from "./text";
import { SourceFormatError, type JobSource, type NormalizedJob } from "./types";

// Greenhouse public job boards: https://developers.greenhouse.io/job-board.html
// One request per company in GREENHOUSE_BOARDS (the slug in boards.greenhouse.io/<slug>).
const TTL_MS = 6 * 60 * 60 * 1000;
// Board responses can be several MB and these hosts can be slow.
const BOARD_TIMEOUT_MS = 90_000;

const GreenhouseJob = z.object({
  id: z.union([z.number(), z.string()]),
  title: z.string(),
  absolute_url: z.string(),
  company_name: z.string().optional(),
  location: z.object({ name: z.string().nullable().optional() }).nullable().optional(),
  content: z.string().optional(),
  first_published: z.string().nullable().optional(),
  updated_at: z.string().nullable().optional(),
  departments: z.array(z.object({ name: z.string() })).optional(),
});

const titleCase = (slug: string) => slug.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

export function mapGreenhouseJob(input: unknown, board: string): NormalizedJob | null {
  const parsed = GreenhouseJob.safeParse(input);
  if (!parsed.success) return null;
  const job = parsed.data;
  const location = job.location?.name?.trim() || "Not specified";
  return {
    source: "greenhouse",
    externalId: `${board}:${job.id}`,
    title: job.title.trim(),
    company: job.company_name?.trim() || titleCase(board),
    location,
    // Greenhouse returns the HTML entity-escaped; htmlToText unescapes it.
    description: htmlToText(job.content ?? ""),
    url: job.absolute_url,
    postedAt: parseDate(job.first_published ?? job.updated_at ?? undefined),
    tags: (job.departments ?? []).map((d) => d.name),
    jobTypes: [],
    salaryText: null,
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: null,
    remoteHint: /\bremote\b/i.test(location) ? true : null,
    visaHint: null,
    raw: { ...job, content: undefined },
  };
}

export const greenhouse: JobSource = {
  id: "greenhouse",
  name: "Greenhouse boards",
  homepage: "https://www.greenhouse.com",
  category: "company",
  disabledReason: () => (env.GREENHOUSE_BOARDS.length ? null : "Add company slugs to GREENHOUSE_BOARDS"),
  async fetchJobs(_query, ctx) {
    const jobs: NormalizedJob[] = [];
    for (const board of env.GREENHOUSE_BOARDS) {
      const url = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board)}/jobs?content=true`;
      let data: { jobs?: unknown };
      try {
        data = await ctx.getJson(url, { ttlMs: TTL_MS, timeoutMs: BOARD_TIMEOUT_MS });
      } catch (error) {
        // One wrong slug shouldn't fail the others.
        ctx.log(`Greenhouse "${board}": ${(error as Error).message}`);
        continue;
      }
      if (!Array.isArray(data?.jobs)) throw new SourceFormatError("Greenhouse", `missing \`jobs\` array for "${board}"`);
      for (const item of data.jobs) {
        const job = mapGreenhouseJob(item, board);
        if (job) jobs.push(job);
      }
    }
    return jobs;
  },
};
