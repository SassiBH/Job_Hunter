import type { SearchQuery } from "./types";

// Helpers for sources that search by keyword/location (Himalayas, Adzuna,
// Jooble, JSearch). Request counts are capped to stay inside free-tier quotas.

/** What to search for: target titles, or the top skills when there are none. */
export function searchTerms(query: SearchQuery, max: number): string[] {
  const terms = query.titles.length ? query.titles : query.skills.slice(0, 2).length ? [query.skills.slice(0, 2).join(" ")] : [];
  return [...new Set(terms.map((t) => t.trim()).filter(Boolean))].slice(0, max);
}

/** Countries to search in: home first, then relocation countries. */
export function searchCountries(query: SearchQuery, max: number, supported?: Set<string>): string[] {
  const codes = (query.countries ?? []).filter((c) => !supported || supported.has(c));
  return [...new Set(codes)].slice(0, max);
}

/** Every combination of terms and countries, for a capped set of requests. */
export function combos<A, B>(as: A[], bs: B[]): [A, B][] {
  return as.flatMap((a) => bs.map((b) => [a, b] as [A, B]));
}
