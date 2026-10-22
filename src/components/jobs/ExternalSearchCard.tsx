"use client";

import { ChevronRight, ExternalLink, Search } from "lucide-react";
import { Card } from "@/components/ui";
import type { Preferences } from "@/schemas/preferences";
import type { WorkModeChoice } from "./WorkModeTabs";

// Job sites we can't read: LinkedIn forbids it, Welcome to the Jungle blocks
// automated requests and Relocate.me only renders its jobs in the browser. So
// instead of fetching their jobs we link to their own search, pre-filled from
// your preferences.
const MAX_TITLES = 3;
const MAX_COUNTRIES = 3;

export interface SearchLink {
  label: string;
  href: string;
}

export interface SiteLinks {
  site: string;
  links: SearchLink[];
}

/** LinkedIn job search: newest first, posted in the past week; `remote` adds the remote filter. */
export function linkedInSearchUrl(title: string, location: string, remote = false): string {
  const params = new URLSearchParams({ keywords: title, location, f_TPR: "r604800", sortBy: "DD" });
  if (remote) params.set("f_WT", "2");
  return `https://www.linkedin.com/jobs/search/?${params}`;
}

/** Welcome to the Jungle search; `remote` keeps fully remote jobs only. */
export function welcomeToTheJungleUrl(title: string, remote = false): string {
  const params = new URLSearchParams({ query: title });
  if (remote) params.append("refinementList[remote][]", "fulltime");
  return `https://www.welcometothejungle.com/en/jobs?${params}`;
}

/** Relocate.me lists only jobs that come with relocation support. */
export function relocateMeUrl(title: string): string {
  return `https://relocate.me/search?${new URLSearchParams({ query: title })}`;
}

/** Searches for the chosen kind of offer: remote, in your country, or in the countries you'd move to. */
export function linkedInLinks(prefs: Preferences, mode: WorkModeChoice): SearchLink[] {
  const titles = prefs.targetTitles.slice(0, MAX_TITLES);
  const abroad = prefs.relocationCountries.slice(0, MAX_COUNTRIES);
  return titles.flatMap((title) => [
    ...(mode === "" || mode === "remote" ? [{ label: `${title} · Remote`, href: linkedInSearchUrl(title, "Worldwide", true) }] : []),
    ...((mode === "" || mode === "local") && prefs.homeCountry
      ? [{ label: `${title} · ${prefs.homeCountry}`, href: linkedInSearchUrl(title, prefs.homeCountry) }]
      : []),
    ...(mode === "" || mode === "relocation" ? abroad.map((c) => ({ label: `${title} · ${c}`, href: linkedInSearchUrl(title, c) })) : []),
  ]);
}

/** Every site with links for the chosen kind of offer; sites with none are left out. */
export function externalSearchLinks(prefs: Preferences, mode: WorkModeChoice): SiteLinks[] {
  const titles = prefs.targetTitles.slice(0, MAX_TITLES);
  const remote = mode === "remote";
  const sites: SiteLinks[] = [
    { site: "LinkedIn", links: linkedInLinks(prefs, mode) },
    // International, mostly Europe; no country filter we can pre-fill reliably.
    {
      site: "Welcome to the Jungle",
      links: mode === "local" ? [] : titles.map((t) => ({ label: remote ? `${t} · Remote` : t, href: welcomeToTheJungleUrl(t, remote) })),
    },
    {
      site: "Relocate.me",
      links: mode === "" || mode === "relocation" ? titles.map((t) => ({ label: `${t} · Relocation`, href: relocateMeUrl(t) })) : [],
    },
  ];
  return sites.filter((s) => s.links.length > 0);
}

export function ExternalSearchCard({ prefs, mode }: { prefs: Preferences | null; mode: WorkModeChoice }) {
  const sites = prefs ? externalSearchLinks(prefs, mode) : [];
  if (sites.length === 0) return null;

  return (
    <Card>
      <details className="group">
        <summary className="flex cursor-pointer list-none items-start gap-3 [&::-webkit-details-marker]:hidden">
          <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary">
            <Search className="size-4" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-base font-semibold text-fg">Also search on {sites.map((s) => s.site).join(", ")}</span>
            <span className="mt-0.5 block text-sm text-muted">
              These sites don&apos;t let other apps read their jobs, so the links open their own search in a new tab.
            </span>
          </span>
          <ChevronRight className="mt-1.5 size-4 shrink-0 text-faint transition-transform group-open:rotate-90" aria-hidden />
        </summary>

        <div className="mt-4 space-y-4">
          {sites.map((s) => (
            <div key={s.site}>
              <h3 className="mb-2 text-sm font-medium text-fg">{s.site}</h3>
              <div className="flex flex-wrap gap-2">
                {s.links.map((l) => (
                  <a
                    key={l.href}
                    href={l.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-3 py-1.5 text-sm text-fg transition-colors hover:border-primary hover:text-primary"
                  >
                    {l.label}
                    <ExternalLink className="size-3.5 text-faint" aria-hidden />
                  </a>
                ))}
              </div>
            </div>
          ))}
        </div>
      </details>
    </Card>
  );
}
