import { XMLParser } from "fast-xml-parser";
import { z } from "zod";
import { cleanTags, decodeEntities, htmlToText, parseDate } from "./text";
import { SourceFormatError, type JobSource, type NormalizedJob } from "./types";

// https://weworkremotely.com/remote-jobs.rss — public RSS feed of the latest
// remote jobs (about 100). Link back to the listing. Cached 1 h (the feed's ttl).
const FEED_URL = "https://weworkremotely.com/remote-jobs.rss";
const TTL_MS = 60 * 60 * 1000;

const parser = new XMLParser({ ignoreAttributes: true, processEntities: true, htmlEntities: true, trimValues: true });

const Item = z.object({
  title: z.coerce.string(),
  link: z.coerce.string(),
  guid: z.coerce.string().optional(),
  description: z.coerce.string().optional(),
  pubDate: z.coerce.string().optional(),
  region: z.coerce.string().optional(),
  country: z.coerce.string().optional(),
  state: z.coerce.string().optional(),
  skills: z.coerce.string().optional(),
  category: z.coerce.string().optional(),
  type: z.coerce.string().optional(),
});

/** "Acme: Senior Developer" -> ["Acme", "Senior Developer"] */
function splitTitle(title: string): { company: string; title: string } {
  const i = title.indexOf(": ");
  return i > 0 ? { company: title.slice(0, i).trim(), title: title.slice(i + 2).trim() } : { company: "", title: title.trim() };
}

/** Flags and "and" from "🇬🇧 United Kingdom, 🇸🇬 Singapore, and 🇺🇸 United States". */
function cleanCountries(s: string): string {
  return s
    .replace(/\p{Regional_Indicator}/gu, "")
    .replace(/,?\s+and\s+/g, ", ")
    .replace(/\s+/g, " ")
    .trim();
}

export function mapWwrItem(input: unknown): NormalizedJob | null {
  const parsed = Item.safeParse(input);
  if (!parsed.success) return null;
  const item = parsed.data;
  const { company, title } = splitTitle(decodeEntities(item.title));
  if (!title || !item.link) return null;
  const countries = cleanCountries(item.country ?? "");
  const region = (item.region ?? "").trim();
  return {
    source: "weworkremotely",
    externalId: item.guid || item.link,
    title,
    company: company || "Unknown company",
    // Countries are the stricter restriction; "Anywhere in the World" is worldwide.
    location: countries || (/anywhere/i.test(region) ? "Worldwide" : region) || "Remote",
    description: htmlToText(item.description ?? ""),
    url: item.link,
    postedAt: parseDate(item.pubDate),
    tags: cleanTags([...(item.skills ?? "").split(","), item.category ?? ""]),
    jobTypes: cleanTags([item.type ?? ""]),
    salaryText: null,
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: null,
    remoteHint: true, // We Work Remotely only lists remote jobs
    visaHint: null,
    raw: { ...item, description: undefined },
  };
}

export const weworkremotely: JobSource = {
  id: "weworkremotely",
  name: "We Work Remotely",
  homepage: "https://weworkremotely.com",
  category: "remote",
  disabledReason: () => null,
  async fetchJobs(_query, ctx) {
    const xml = await ctx.getText(FEED_URL, { ttlMs: TTL_MS });
    let doc: { rss?: { channel?: { item?: unknown } } };
    try {
      doc = parser.parse(xml);
    } catch {
      throw new SourceFormatError("We Work Remotely", "the RSS feed could not be parsed");
    }
    const items = doc.rss?.channel?.item;
    if (items === undefined) throw new SourceFormatError("We Work Remotely", "no <item> elements in the feed");
    const list = Array.isArray(items) ? items : [items];
    const jobs = list.map(mapWwrItem);
    const skipped = jobs.filter((j) => j === null).length;
    if (skipped) ctx.log(`We Work Remotely: skipped ${skipped} malformed items`);
    return jobs.filter((j): j is NormalizedJob => j !== null);
  },
};
