import { matchJob } from "@/lib/search/match";
import { cleanTags, parseDate } from "./text";
import { SourceFormatError, type JobSource, type NormalizedJob } from "./types";

// https://www.keejob.com/llms.txt — Keejob (Tunisia) publishes every active
// offer as one line in llms-full.txt, and each offer as Markdown (same URL,
// `.md` instead of the final `/`). We read the list (one request), then fetch
// the Markdown only for offers that match the profile, so they get a
// description. Link back to the listing.
const LIST_URL = "https://www.keejob.com/llms-full.txt";
const LIST_TTL_MS = 6 * 60 * 60 * 1000;
const DETAIL_TTL_MS = 24 * 60 * 60 * 1000;
/** Offers whose Markdown is fetched; requests to one host are spaced 1.5 s apart. */
const MAX_DETAILS = 20;

// - [Title](https://www.keejob.com/offres-emploi/248909/slug.md): Company · Place · CDI · Sur site · publiée le 2026-10-22
const LINE = /^- \[(.+)\]\((https:\/\/www\.keejob\.com\/offres-emploi\/(\d+)\/[^)\s]+)\.md\): (.+)$/;
const POSTED = /^publiée le (\d{4}-\d{2}-\d{2})$/;
const WORK_MODES: Record<string, boolean | null> = { "Télétravail": true, Hybride: null, "Sur site": false };

export function mapKeejobLine(line: string): NormalizedJob | null {
  const m = LINE.exec(line.trim());
  if (!m) return null;
  const [, title, base, id, rest] = m;
  const parts = rest.split(" · ").map((p) => p.trim());
  const posted = parts.length > 1 ? POSTED.exec(parts.at(-1)!) : null;
  if (posted) parts.pop();
  const mode = parts.find((p) => p in WORK_MODES);
  const [company = "", location = "", ...others] = parts.filter((p) => p !== mode);
  return {
    source: "keejob",
    externalId: id,
    title: title.trim(),
    company: company || "Unknown company",
    location: location || "Tunisie",
    description: "",
    url: `${base}/`,
    postedAt: parseDate(posted?.[1]),
    tags: [],
    // "CDI, SIVP"
    jobTypes: cleanTags(others.join(", ").split(",")),
    salaryText: null,
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: null,
    remoteHint: mode ? WORK_MODES[mode] : null,
    visaHint: null,
    raw: { line },
  };
}

/** Description and job families ("Métiers") from an offer's Markdown page. */
export function parseKeejobMarkdown(md: string): { description: string; tags: string[] } {
  const metiers = /^- \*\*Métiers\*\* : (.+)$/m.exec(md)?.[1] ?? "";
  const body = md.split(/^## Description\s*$/m)[1] ?? "";
  const description = body
    .replace(/\*\*/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { description, tags: cleanTags(metiers.split(",")) };
}

export const keejob: JobSource = {
  id: "keejob",
  name: "Keejob",
  homepage: "https://www.keejob.com",
  category: "local",
  disabledReason: () => null,
  async fetchJobs(query, ctx) {
    const text = await ctx.getText(LIST_URL, { ttlMs: LIST_TTL_MS });
    const lines = text.split("\n").filter((l) => l.startsWith("- ["));
    if (lines.length === 0 && !/offres actives/i.test(text)) throw new SourceFormatError("Keejob", "no offers in llms-full.txt");
    const jobs = lines.map(mapKeejobLine).filter((j): j is NormalizedJob => j !== null);
    if (jobs.length < lines.length) ctx.log(`Keejob: skipped ${lines.length - jobs.length} malformed lines`);

    const matching = jobs.filter((job) => matchJob(job, query).matched);
    if (matching.length > MAX_DETAILS) ctx.log(`Keejob: descriptions fetched for the ${MAX_DETAILS} newest of ${matching.length} matches`);
    let failed = 0;
    for (const job of matching.slice(0, MAX_DETAILS)) {
      try {
        const md = await ctx.getText(`${job.url.replace(/\/$/, "")}.md`, { ttlMs: DETAIL_TTL_MS });
        const { description, tags } = parseKeejobMarkdown(md);
        job.description = description;
        job.tags = tags;
      } catch {
        failed++;
      }
    }
    if (failed) ctx.log(`Keejob: ${failed} descriptions could not be loaded`);
    return jobs;
  },
};
