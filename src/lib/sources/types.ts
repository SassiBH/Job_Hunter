// Common contract for job sources. To add a source, implement JobSource in a
// new file in this folder and register it in registry.ts.

export type SourceCategory = "remote" | "visa" | "local" | "general" | "company";

export interface SearchQuery {
  /** Target job titles from the search preferences. */
  titles: string[];
  /** Hard skills from the profile, used for relevance filtering. */
  skills: string[];
  /** ISO 3166-1 alpha-2 codes: your home country first, then relocation countries. For sources that search by location. */
  countries?: string[];
  /** Home city, for sources that search by city. */
  city?: string;
}

export interface NormalizedJob {
  source: string;
  externalId: string;
  title: string;
  company: string;
  location: string;
  /** Plain text (HTML already stripped). */
  description: string;
  /** Link back to the listing on the source site (required by most source terms). */
  url: string;
  postedAt: Date | null;
  tags: string[];
  jobTypes: string[];
  salaryText: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  /** true/false when the source says so explicitly, null when unknown. */
  remoteHint: boolean | null;
  visaHint: boolean | null;
  raw: unknown;
}

export interface GetJsonOptions {
  /** Reuse a cached response younger than this. */
  ttlMs: number;
  headers?: Record<string, string>;
  /** JSON body; makes the request a POST. */
  body?: unknown;
  /** Cache key to use instead of the URL, e.g. one without the API key in it. */
  cacheKey?: string;
  /** Overall time limit for the request; large feeds on slow hosts need more than the default 30 s. */
  timeoutMs?: number;
}

/** Services a source gets from the search runner; replaced by fakes in tests. */
export interface SourceContext {
  getJson<T = unknown>(url: string, options: GetJsonOptions): Promise<T>;
  /** For non-JSON responses (RSS). */
  getText(url: string, options: GetJsonOptions): Promise<string>;
  log(message: string): void;
}

export interface JobSource {
  id: string;
  name: string;
  /** Source home page, shown next to every offer for attribution. */
  homepage: string;
  category: SourceCategory;
  /** null when the source can run; otherwise a human-readable reason (e.g. missing API key). */
  disabledReason(): string | null;
  fetchJobs(query: SearchQuery, ctx: SourceContext): Promise<NormalizedJob[]>;
}

export class SourceFormatError extends Error {
  constructor(source: string, detail: string) {
    super(`${source} returned data in an unexpected format: ${detail}`);
    this.name = "SourceFormatError";
  }
}
