"use client";

import { Briefcase } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Input, PageHeader, Select, Skeleton, Spinner } from "@/components/ui";
import { apiFetch } from "@/lib/fetcher";
import type { Facet, JobListResult } from "@/lib/jobs/query";
import type { Preferences } from "@/schemas/preferences";
import { JobCard } from "./JobCard";
import { LinkedInCard } from "./LinkedInCard";
import { ScorePanel } from "./ScorePanel";
import { ClassifyControl, SearchPanel } from "./SearchPanel";
import { useSources } from "./useSources";
import { WorkModeTabs, type WorkModeChoice } from "./WorkModeTabs";

/** Options with counts; keeps the selected value listed even when its count is 0. */
function FacetOptions({ facets, selected }: { facets?: Facet[]; selected?: string }) {
  const list = facets ?? [];
  return (
    <>
      {selected && !list.some((f) => f.value === selected) && <option value={selected}>{selected}</option>}
      {list.map((f) => (
        <option key={f.value} value={f.value}>
          {f.label} ({f.count})
        </option>
      ))}
    </>
  );
}

const MIN_SCORE_OPTIONS = [
  { value: "0", label: "Any match score" },
  { value: "50", label: "Score 50+" },
  { value: "70", label: "Score 70+" },
  { value: "85", label: "Score 85+" },
];

const POSTED_OPTIONS = [
  { value: "0", label: "Any time" },
  { value: "1", label: "Last 24 hours" },
  { value: "3", label: "Last 3 days" },
  { value: "7", label: "Last week" },
  { value: "30", label: "Last month" },
];

export function JobsPage() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { sources, nameOf } = useSources();

  const q = params.get("q") ?? "";
  const source = params.get("source") ?? "";
  const posted = params.get("posted") ?? "0";
  const modeParam = params.get("mode");
  const workMode: WorkModeChoice = modeParam === "local" || modeParam === "remote" || modeParam === "relocation" ? modeParam : "";
  const visa = params.get("visa") ?? "";
  const country = params.get("country") ?? "";
  // Hidden by default: a job you can't apply to shouldn't top "best match".
  const hideIneligible = params.get("eligible") !== "all";
  const sort = params.get("sort") === "newest" ? "newest" : "match";
  const minScore = params.get("min") ?? "0";
  const page = Number(params.get("page") ?? "1") || 1;
  const anyFilter = Boolean(
    q || source || posted !== "0" || workMode || visa || country || minScore !== "0",
  );

  const [draftQ, setDraftQ] = useState(q);
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  useEffect(() => {
    apiFetch<Preferences>("/api/preferences")
      .then(setPrefs)
      .catch(() => setPrefs(null));
  }, []);
  const [reloadKey, setReloadKey] = useState(0);
  // Each response is tagged with the request it answers; loading = no answer for the current one.
  const [response, setResponse] = useState<{ key: string; result?: JobListResult; error?: string } | null>(null);
  const reload = useCallback(() => setReloadKey((k) => k + 1), []);
  // Remount the scoring panel after a search so it picks up the scoring task the search started.
  const [searchRuns, setSearchRuns] = useState(0);
  const searchFinished = useCallback(() => {
    reload();
    setSearchRuns((n) => n + 1);
  }, [reload]);

  const apiQuery = new URLSearchParams({ page: String(page), pageSize: "20" });
  if (q) apiQuery.set("q", q);
  if (source) apiQuery.set("source", source);
  if (posted !== "0") apiQuery.set("postedWithinDays", posted);
  if (workMode) apiQuery.set("workMode", workMode);
  if (visa) apiQuery.set("visa", visa);
  if (country) apiQuery.set("country", country);
  if (hideIneligible) apiQuery.set("hideIneligible", "1");
  apiQuery.set("sort", sort);
  if (minScore !== "0") apiQuery.set("minScore", minScore);
  const requestKey = `${apiQuery}#${reloadKey}`;

  const loading = response?.key !== requestKey;
  const result = response?.result ?? null;
  const error = response?.key === requestKey ? (response.error ?? null) : null;

  // Filters live in the URL so they survive navigating to a job and back.
  const setParams = useCallback(
    (updates: Record<string, string>) => {
      const next = new URLSearchParams(params);
      for (const [key, value] of Object.entries(updates)) {
        if (value && value !== "0") next.set(key, value);
        else next.delete(key);
      }
      if (!("page" in updates)) next.delete("page");
      router.replace(`${pathname}?${next}`, { scroll: false });
    },
    [params, pathname, router],
  );

  // Debounce the text filter.
  useEffect(() => {
    if (draftQ === q) return;
    const t = setTimeout(() => setParams({ q: draftQ.trim() }), 300);
    return () => clearTimeout(t);
  }, [draftQ, q, setParams]);

  useEffect(() => {
    const key = requestKey;
    const url = `/api/jobs?${key.split("#")[0]}`;
    let cancelled = false;
    apiFetch<JobListResult>(url)
      .then((r) => !cancelled && setResponse({ key, result: r }))
      .catch((e: Error) => !cancelled && setResponse((prev) => ({ key, result: prev?.result, error: e.message })));
    return () => {
      cancelled = true;
    };
  }, [requestKey]);

  const counts = Object.fromEntries(result?.facets.sources.map((f) => [f.source, f.count]) ?? []);
  const pages = result ? Math.max(1, Math.ceil(result.total / result.pageSize)) : 1;

  return (
    <div className="space-y-6">
      <PageHeader icon={Briefcase} title="Jobs" description="Search, filter and score offers that match your profile." />

      <SearchPanel onFinished={searchFinished} />
      <ScorePanel key={searchRuns} onFinished={reload} />

      <div className="space-y-3">
        <WorkModeTabs
          value={workMode}
          onChange={(mode) => setParams({ mode })}
          facets={result?.facets.workMode}
          homeCountry={prefs?.homeCountry}
        />
        {workMode === "relocation" && prefs && prefs.relocationCountries.length === 0 && (
          <Alert tone="info">
            Relocation offers are jobs in the countries you&apos;d move to, and you haven&apos;t listed any yet.{" "}
            <Link href="/profile" className="font-medium underline">
              Add relocation countries
            </Link>{" "}
            in your search preferences, then search again.
          </Alert>
        )}
        <Input
          type="search"
          aria-label="Filter by title, company or location"
          placeholder="Filter by title, company or location"
          value={draftQ}
          onChange={(e) => setDraftQ(e.target.value)}
        />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Select aria-label="Sort" value={sort} onChange={(e) => setParams({ sort: e.target.value === "newest" ? "newest" : "" })}>
            <option value="match">Best match first</option>
            <option value="newest">Newest first</option>
          </Select>
          <Select aria-label="Minimum match score" value={minScore} onChange={(e) => setParams({ min: e.target.value })}>
            {MIN_SCORE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
          <Select aria-label="Visa sponsorship" value={visa} onChange={(e) => setParams({ visa: e.target.value })}>
            <option value="">Any visa status</option>
            <FacetOptions facets={result?.facets.visa} />
          </Select>
          <Select aria-label="Country" value={country} onChange={(e) => setParams({ country: e.target.value })}>
            <option value="">Any country</option>
            <FacetOptions facets={result?.facets.country} selected={country} />
          </Select>
          <Select aria-label="Source" value={source} onChange={(e) => setParams({ source: e.target.value })}>
            <option value="">All sources</option>
            {sources.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({counts[s.id] ?? 0})
              </option>
            ))}
          </Select>
          <Select aria-label="Date posted" value={posted} onChange={(e) => setParams({ posted: e.target.value })}>
            {POSTED_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-sm text-muted">
            <input
              type="checkbox"
              className="size-4 rounded border-line-strong"
              checked={hideIneligible}
              onChange={(e) => setParams({ eligible: e.target.checked ? "" : "all" })}
            />
            Hide remote jobs I&apos;m not eligible for
          </label>
          <ClassifyControl onFinished={reload} />
        </div>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      {loading && !result ? (
        <div className="space-y-3" role="status" aria-label="Loading offers">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-32 w-full rounded-xl" />
          ))}
        </div>
      ) : result && result.total === 0 ? (
        <p className="rounded-lg border border-dashed border-line-strong p-8 text-center text-sm text-muted">
          {anyFilter || result.facets.sources.some((f) => f.count > 0)
            ? "No offers match these filters."
            : "No offers yet. Click “Search now” to fetch jobs that match your profile."}
        </p>
      ) : (
        result && (
          <>
            <p className="text-sm text-muted">
              {result.total} offer{result.total === 1 ? "" : "s"}
              {loading && <Spinner className="ml-2 size-3" />}
            </p>
            <ul className="space-y-3">
              {result.items.map((job) => (
                <JobCard key={job.id} job={job} nameOf={nameOf} />
              ))}
            </ul>
            {pages > 1 && (
              <nav className="flex items-center justify-between" aria-label="Pagination">
                <Button variant="secondary" disabled={page <= 1} onClick={() => setParams({ page: String(page - 1) })}>
                  ← Previous
                </Button>
                <span className="text-sm text-muted">
                  Page {page} of {pages}
                </span>
                <Button variant="secondary" disabled={page >= pages} onClick={() => setParams({ page: String(page + 1) })}>
                  Next →
                </Button>
              </nav>
            )}
          </>
        )
      )}

      <LinkedInCard prefs={prefs} mode={workMode} />
    </div>
  );
}
