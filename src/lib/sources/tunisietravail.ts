import { z } from "zod";
import { searchTerms } from "./query";
import { decodeEntities, htmlToText, parseDate } from "./text";
import { SourceFormatError, type JobSource, type NormalizedJob } from "./types";

// https://www.tunisietravail.net — Tunisian job board on WordPress. We use the
// public WordPress REST API: a keyword search per target title, plus the
// category list, which holds the place of each offer (governorates under
// "Tunisie", other countries under "Pays") and its job family. Posts read
// "Company recrute Title". Link back to the post.
const API_URL = "https://www.tunisietravail.net/wp-json/wp/v2";
const POSTS_TTL_MS = 6 * 60 * 60 * 1000;
const CATEGORIES_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_TERMS = 3;
const PER_TERM = 30;
const MAX_CATEGORY_PAGES = 5;

const COUNTRIES_PARENT = 1069508; // "Pays"
const TUNISIA = 1069509; // "Tunisie", parent of the governorates
const ROOT = 1; // "Offres d'emploi et recrutement", parent of the sectors

const Post = z.object({
  id: z.number(),
  date_gmt: z.string().optional(),
  link: z.string(),
  title: z.object({ rendered: z.string() }),
  content: z.object({ rendered: z.string() }).optional(),
  excerpt: z.object({ rendered: z.string() }).optional(),
  categories: z.array(z.number()).optional(),
});

const Category = z.object({ id: z.number(), name: z.string(), parent: z.number() });
export type TunisieTravailCategory = z.infer<typeof Category>;

/** "Xtensus Tunisie recrute Responsable Commercial" -> company + title. */
function splitTitle(title: string): { company: string; title: string } {
  const m = /^(.+?)\s+recrute(?:nt)?\s+(?:des\s+|un\(e\)\s+|une?\s+)?(.+)$/i.exec(title);
  return m ? { company: m[1].trim(), title: m[2].trim() } : { company: "", title: title.trim() };
}

export function mapTunisieTravailPost(input: unknown, categories: Map<number, TunisieTravailCategory>): NormalizedJob | null {
  const parsed = Post.safeParse(input);
  if (!parsed.success) return null;
  const post = parsed.data;
  const { company, title } = splitTitle(decodeEntities(post.title.rendered));
  if (!title) return null;

  const cats = (post.categories ?? []).map((id) => categories.get(id)).filter((c): c is TunisieTravailCategory => !!c);
  const governorates = cats.filter((c) => c.parent === TUNISIA).map((c) => c.name);
  const abroad = cats.filter((c) => c.parent === COUNTRIES_PARENT && c.id !== TUNISIA).map((c) => c.name);
  const inTunisia = governorates.length > 0 || cats.some((c) => c.id === TUNISIA);
  const location = governorates.length
    ? `${governorates.join(", ")}, Tunisie`
    : abroad.length
      ? abroad.join(", ")
      : inTunisia
        ? "Tunisie"
        : "Not specified";
  // Only top-level sectors ("IT", "Administrative"): job families below them
  // lump several stacks together ("Développeur .Net C# VB Java J2ee"), which
  // would credit a C# developer with a Java job.
  const tags = cats
    .filter((c) => c.parent === ROOT && c.id !== COUNTRIES_PARENT)
    .map((c) => decodeEntities(c.name));

  return {
    source: "tunisietravail",
    externalId: String(post.id),
    title,
    company: company || "Unknown company",
    location,
    description: htmlToText(post.content?.rendered ?? post.excerpt?.rendered ?? ""),
    url: post.link,
    postedAt: parseDate(post.date_gmt),
    tags,
    jobTypes: [],
    salaryText: null,
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: null,
    remoteHint: null,
    visaHint: null,
    raw: { id: post.id, categories: post.categories },
  };
}

export const tunisietravail: JobSource = {
  id: "tunisietravail",
  name: "Tunisie Travail",
  homepage: "https://www.tunisietravail.net",
  category: "local",
  disabledReason: () => null,
  async fetchJobs(query, ctx) {
    const terms = searchTerms(query, MAX_TERMS);
    if (terms.length === 0) return [];

    const categories = new Map<number, TunisieTravailCategory>();
    for (let page = 1; page <= MAX_CATEGORY_PAGES; page++) {
      const data = await ctx.getJson<unknown[]>(`${API_URL}/categories?per_page=100&page=${page}&_fields=id,name,parent`, {
        ttlMs: CATEGORIES_TTL_MS,
      });
      if (!Array.isArray(data)) throw new SourceFormatError("Tunisie Travail", "the category list is not an array");
      for (const item of data) {
        const c = Category.safeParse(item);
        if (c.success) categories.set(c.data.id, c.data);
      }
      if (data.length < 100) break;
    }

    const byId = new Map<string, NormalizedJob>();
    let skipped = 0;
    for (const term of terms) {
      const url = `${API_URL}/posts?search=${encodeURIComponent(term)}&orderby=date&per_page=${PER_TERM}&_fields=id,date_gmt,link,title,content,categories`;
      const data = await ctx.getJson<unknown[]>(url, { ttlMs: POSTS_TTL_MS });
      if (!Array.isArray(data)) throw new SourceFormatError("Tunisie Travail", "the post list is not an array");
      for (const item of data) {
        const job = mapTunisieTravailPost(item, categories);
        if (!job) skipped++;
        else if (!byId.has(job.externalId)) byId.set(job.externalId, job);
      }
    }
    if (skipped) ctx.log(`Tunisie Travail: skipped ${skipped} malformed posts`);
    return [...byId.values()];
  },
};
