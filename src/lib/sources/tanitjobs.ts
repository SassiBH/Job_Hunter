import { searchTerms } from "./query";
import { cleanTags, decodeEntities, htmlToText } from "./text";
import { SourceFormatError, type JobSource, type NormalizedJob } from "./types";

// https://www.tanitjobs.com — Tunisia's largest job board. It has no API and
// its RSS feed only carries the 10 newest offers, so we read the first page of
// its keyword search (allowed by robots.txt), once per target title.
// Cards carry a short excerpt, not the full description. Link back to the listing.
const SEARCH_URL = "https://www.tanitjobs.com/jobs/";
const TTL_MS = 6 * 60 * 60 * 1000;
const MAX_TERMS = 3;

const CARD_START = '<div class="sj-job-card"';
const WORK_MODES: Record<string, boolean | null> = { "télétravail": true, hybride: null, "sur site": false, presentiel: false };

const text = (html: string | undefined) => (html ? htmlToText(html).replace(/\s+/g, " ").trim() : "");

/** "25/09/2026" -> Date (UTC midnight). */
function parseFrenchDate(value: string): Date | null {
  const m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(value);
  return m ? new Date(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]))) : null;
}

export function mapTanitjobsCard(html: string): NormalizedJob | null {
  const id = /^<div class="sj-job-card" id="(\d+)"/.exec(html)?.[1];
  const title = /class="sj-card-title">\s*<a href="([^"]+)">([\s\S]*?)<\/a>/.exec(html);
  if (!id || !title) return null;
  const company = text(/class="sj-card-company">\s*<a[^>]*>([\s\S]*?)<\/a>/.exec(html)?.[1]);
  const tag = (kind: string) => text(new RegExp(`class="sj-card-tag sj-${kind}">([\\s\\S]*?)</span>`).exec(html)?.[1]);
  const mode = tag("worktype");
  const description = text(/class="sj-card-desc">([\s\S]*?)<\/div>/.exec(html)?.[1]);
  return {
    source: "tanitjobs",
    externalId: id,
    title: text(title[2]),
    company: company || "Unknown company",
    location: tag("loc") || "Tunisie",
    description,
    url: decodeEntities(title[1]),
    postedAt: parseFrenchDate(/class="sj-card-date">([\s\S]*?)<\/span>/.exec(html)?.[1] ?? ""),
    tags: [],
    jobTypes: cleanTags([tag("type")]),
    salaryText: null,
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: null,
    remoteHint: mode ? (WORK_MODES[mode.toLowerCase()] ?? null) : null,
    visaHint: null,
    raw: { id, mode },
  };
}

/** Every job card on a search results page. */
export function parseTanitjobsPage(html: string): NormalizedJob[] {
  return html
    .split(CARD_START)
    .slice(1)
    .map((chunk) => mapTanitjobsCard(CARD_START + chunk))
    .filter((j): j is NormalizedJob => j !== null);
}

export const tanitjobs: JobSource = {
  id: "tanitjobs",
  name: "Tanitjobs",
  homepage: "https://www.tanitjobs.com",
  category: "local",
  disabledReason: () => null,
  async fetchJobs(query, ctx) {
    const byId = new Map<string, NormalizedJob>();
    for (const term of searchTerms(query, MAX_TERMS)) {
      const html = await ctx.getText(`${SEARCH_URL}?keywords=${encodeURIComponent(term)}`, { ttlMs: TTL_MS });
      if (!html.includes("sj-pagination") && !html.includes(CARD_START)) {
        throw new SourceFormatError("Tanitjobs", "the search page has no job list");
      }
      for (const job of parseTanitjobsPage(html)) if (!byId.has(job.externalId)) byId.set(job.externalId, job);
    }
    return [...byId.values()];
  },
};
