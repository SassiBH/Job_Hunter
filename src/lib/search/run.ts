import { classifyStaleOffers, describeStats } from "@/lib/classify";
import { getPreferences, getProfile } from "@/lib/profile";
import { updatePrefilterScores } from "@/lib/scoring";
import { findCountry } from "@/lib/classify/geo";
import { getJsonCached, getTextCached } from "@/lib/sources/http";
import { enabledSources } from "@/lib/sources/registry";
import type { JobSource, SearchQuery, SourceContext } from "@/lib/sources/types";
import type { Reporter, TaskOutcome } from "@/lib/tasks/runner";
import { matchJob } from "./match";
import { storeJobs } from "./store";

export type SourceRunStatus = "pending" | "running" | "ok" | "failed";

export interface SourceRun {
  id: string;
  name: string;
  status: SourceRunStatus;
  fetched: number;
  matched: number;
  added: number;
  updated: number;
  error: string | null;
  notes: string[];
}

export interface SearchDetails {
  query: SearchQuery;
  sources: SourceRun[];
}

export class SearchSetupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SearchSetupError";
  }
}

/** Build the query from the saved profile, or explain what is missing. */
export async function buildQuery(): Promise<SearchQuery> {
  const [stored, prefs] = await Promise.all([getProfile(), getPreferences()]);
  // Home country first, then relocation countries; used by sources that search by location.
  const countries = [prefs.homeCountry || prefs.homeCity, ...prefs.relocationCountries]
    .map((c) => findCountry(c)?.code)
    .filter((c): c is string => Boolean(c));
  const query: SearchQuery = {
    titles: prefs.targetTitles,
    skills: stored?.profile.skills.hard ?? [],
    countries: [...new Set(countries)],
    city: prefs.homeCity,
  };
  if (query.titles.length === 0 && query.skills.length === 0) {
    throw new SearchSetupError(
      "Add at least one target job title (or some hard skills) on the Profile page before searching.",
    );
  }
  return query;
}

/** Share of the progress bar for fetching; classification gets the rest. */
const FETCH_SHARE = 0.7;

export async function runSearch(
  query: SearchQuery,
  report: Reporter,
  sources: JobSource[] = enabledSources(),
  classify: typeof classifyStaleOffers = classifyStaleOffers,
  rank: () => Promise<unknown> = updatePrefilterScores,
): Promise<TaskOutcome> {
  if (sources.length === 0) throw new SearchSetupError("All job sources are disabled.");

  const runs: SourceRun[] = sources.map((s) => ({
    id: s.id,
    name: s.name,
    status: "pending",
    fetched: 0,
    matched: 0,
    added: 0,
    updated: 0,
    error: null,
    notes: [],
  }));
  const details = (): SearchDetails => ({ query, sources: runs });
  let done = 0;

  // Store one source's batch at a time: two sources inserting the same
  // dedupKey concurrently would otherwise hit the unique constraint.
  let storeLock: Promise<unknown> = Promise.resolve();
  const store = (jobs: Parameters<typeof storeJobs>[0]) => {
    const result = storeLock.then(() => storeJobs(jobs));
    storeLock = result.catch(() => undefined);
    return result;
  };

  await report({ progress: 0, message: `Searching ${sources.length} sources…`, details: details() });

  // Sources hit different hosts, so they run concurrently; http.ts spaces
  // out requests to the same host.
  await Promise.all(
    sources.map(async (source, i) => {
      const run = runs[i];
      run.status = "running";
      await report({ details: details() });

      const ctx: SourceContext = {
        getJson: (url, options) => getJsonCached(url, options, (note) => run.notes.push(note)),
        getText: (url, options) => getTextCached(url, options, (note) => run.notes.push(note)),
        log: (note) => run.notes.push(note),
      };
      try {
        const jobs = await source.fetchJobs(query, ctx);
        run.fetched = jobs.length;
        const matching = jobs.filter((job) => matchJob(job, query).matched);
        run.matched = matching.length;
        const stored = await store(matching);
        run.added = stored.added;
        run.updated = stored.updated;
        run.status = "ok";
      } catch (error) {
        run.status = "failed";
        run.error = error instanceof Error ? error.message : String(error);
      }
      done++;
      await report({
        progress: FETCH_SHARE * (done / sources.length),
        message: `${done} of ${sources.length} sources done`,
        details: details(),
      });
    }),
  );

  const ok = runs.filter((r) => r.status === "ok");
  if (ok.length === 0) {
    throw new Error(`Every source failed: ${runs.map((r) => `${r.name}: ${r.error}`).join("; ")}`);
  }
  const matched = ok.reduce((n, r) => n + r.matched, 0);
  const added = ok.reduce((n, r) => n + r.added, 0);
  const failed = runs.length - ok.length;
  const found =
    `Found ${matched} matching offers (${added} new) from ${ok.length} source${ok.length === 1 ? "" : "s"}` +
    (failed ? `; ${failed} failed` : "") +
    ".";

  // Classification failing shouldn't throw away a successful fetch.
  let classified: string;
  try {
    classified = describeStats(await classify(report, [FETCH_SHARE, 1]));
  } catch (error) {
    classified = `Classification failed: ${(error as Error).message}`;
  }
  // Free keyword ranking, so "Best match" sorting works before any Claude scoring.
  await rank().catch((error: Error) => console.error("Keyword ranking failed", error));
  return { message: `${found} ${classified}`, details: details() };
}
