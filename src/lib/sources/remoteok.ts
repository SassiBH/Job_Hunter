import { z } from "zod";
import { cleanTags, decodeEntities, fixMojibake, htmlToText, parseDate } from "./text";
import { SourceFormatError, type JobSource, type NormalizedJob } from "./types";

// https://remoteok.com/api
// Terms: link back (followed link) to the Remote OK URL and mention Remote OK
// as the source. The logo is trademarked, so the UI uses the name only.
// The first array element is the legal notice, not a job.
const FEED_URL = "https://remoteok.com/api";
const TTL_MS = 60 * 60 * 1000;

const RemoteOkJob = z.object({
  id: z.union([z.string(), z.number()]),
  position: z.string(),
  company: z.string(),
  url: z.string(),
  date: z.string().optional(),
  epoch: z.number().optional(),
  tags: z.array(z.string()).optional(),
  description: z.string().optional(),
  location: z.string().optional(),
  salary_min: z.number().optional(),
  salary_max: z.number().optional(),
});

/** "Texas, " -> "Texas"; empty -> "Remote". */
function cleanLocation(location: string | undefined): string {
  const parts = fixMojibake(location ?? "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  // Remote OK often repeats the city ("New York, New York, ...").
  const unique = parts.filter((p, i) => p !== parts[i - 1]);
  return unique.join(", ") || "Remote";
}

const text = (s: string) => decodeEntities(fixMojibake(s)).trim();

export function mapRemoteOkJob(input: unknown): NormalizedJob | null {
  const parsed = RemoteOkJob.safeParse(input);
  if (!parsed.success) return null;
  const job = parsed.data;
  const { description, ...rest } = job;
  const min = job.salary_min || null;
  const max = job.salary_max || null;
  return {
    source: "remoteok",
    externalId: String(job.id),
    title: text(job.position),
    company: text(job.company),
    location: cleanLocation(job.location),
    description: htmlToText(fixMojibake(description ?? "")),
    url: job.url,
    postedAt: parseDate(job.date ?? job.epoch),
    tags: cleanTags(job.tags),
    jobTypes: [],
    salaryText: null,
    salaryMin: min,
    salaryMax: max,
    salaryCurrency: min || max ? "USD" : null,
    remoteHint: true, // Remote OK only lists remote jobs
    visaHint: null,
    raw: rest,
  };
}

export const remoteok: JobSource = {
  id: "remoteok",
  name: "Remote OK",
  homepage: "https://remoteok.com",
  category: "remote",
  disabledReason: () => null,
  async fetchJobs(_query, ctx) {
    const data = await ctx.getJson<unknown>(FEED_URL, { ttlMs: TTL_MS });
    if (!Array.isArray(data)) throw new SourceFormatError("Remote OK", "expected an array");
    // Skip the legal-notice element (it has no `id`/`position`).
    const items = data.filter((item) => item && typeof item === "object" && "position" in item);
    const jobs = items.map(mapRemoteOkJob);
    const skipped = jobs.filter((j) => j === null).length;
    if (skipped) ctx.log(`Remote OK: skipped ${skipped} malformed listings`);
    return jobs.filter((j): j is NormalizedJob => j !== null);
  },
};
