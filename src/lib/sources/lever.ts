import { z } from "zod";
import { countryName } from "@/lib/classify/geo";
import { env } from "@/lib/env";
import { cleanTags, htmlToText, parseDate } from "./text";
import type { JobSource, NormalizedJob } from "./types";

// Lever public postings API: https://github.com/lever/postings-api
// One request per company in LEVER_BOARDS (the slug in jobs.lever.co/<slug>).
const TTL_MS = 6 * 60 * 60 * 1000;
// Board responses can be several MB and these hosts can be slow.
const BOARD_TIMEOUT_MS = 90_000;

const LeverPosting = z.object({
  id: z.string(),
  text: z.string(),
  hostedUrl: z.string(),
  createdAt: z.number().optional(),
  country: z.string().nullable().optional(),
  workplaceType: z.string().nullable().optional(),
  descriptionPlain: z.string().optional(),
  additionalPlain: z.string().optional(),
  lists: z.array(z.object({ text: z.string(), content: z.string() })).optional(),
  categories: z
    .object({
      location: z.string().optional(),
      allLocations: z.array(z.string()).optional(),
      commitment: z.string().optional(),
      team: z.string().optional(),
      department: z.string().optional(),
    })
    .optional(),
});

const titleCase = (slug: string) => slug.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

export function mapLeverPosting(input: unknown, board: string): NormalizedJob | null {
  const parsed = LeverPosting.safeParse(input);
  if (!parsed.success) return null;
  const p = parsed.data;
  const places = p.categories?.allLocations?.length ? p.categories.allLocations : p.categories?.location ? [p.categories.location] : [];
  // Add the country name when the city alone wouldn't identify it.
  const country = countryName(p.country ?? null);
  const location = [places.join(", "), country && !places.join(" ").includes(country) ? country : ""].filter(Boolean).join(", ");
  const sections = (p.lists ?? []).map((l) => `${l.text}\n${htmlToText(l.content)}`);
  return {
    source: "lever",
    externalId: `${board}:${p.id}`,
    title: p.text.trim(),
    company: titleCase(board),
    location: location || "Not specified",
    description: [p.descriptionPlain ?? "", ...sections, p.additionalPlain ?? ""].map((s) => s.trim()).filter(Boolean).join("\n\n"),
    url: p.hostedUrl,
    postedAt: parseDate(p.createdAt),
    tags: cleanTags([p.categories?.team ?? "", p.categories?.department ?? ""]),
    jobTypes: cleanTags([p.categories?.commitment ?? ""]),
    salaryText: null,
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: null,
    remoteHint: p.workplaceType === "remote" ? true : p.workplaceType === "onsite" || p.workplaceType === "hybrid" ? false : null,
    visaHint: null,
    raw: { ...p, descriptionPlain: undefined, additionalPlain: undefined, lists: undefined },
  };
}

export const lever: JobSource = {
  id: "lever",
  name: "Lever boards",
  homepage: "https://www.lever.co",
  category: "company",
  disabledReason: () => (env.LEVER_BOARDS.length ? null : "Add company slugs to LEVER_BOARDS"),
  async fetchJobs(_query, ctx) {
    const jobs: NormalizedJob[] = [];
    for (const board of env.LEVER_BOARDS) {
      const url = `https://api.lever.co/v0/postings/${encodeURIComponent(board)}?mode=json`;
      let data: unknown;
      try {
        data = await ctx.getJson(url, { ttlMs: TTL_MS, timeoutMs: BOARD_TIMEOUT_MS });
      } catch (error) {
        ctx.log(`Lever "${board}": ${(error as Error).message}`);
        continue;
      }
      if (!Array.isArray(data)) {
        ctx.log(`Lever "${board}": unexpected response (is the slug right?)`);
        continue;
      }
      for (const item of data) {
        const job = mapLeverPosting(item, board);
        if (job) jobs.push(job);
      }
    }
    return jobs;
  },
};
