"use client";

import { ExternalLink, Search } from "lucide-react";
import { Card } from "@/components/ui";
import type { Preferences } from "@/schemas/preferences";
import type { WorkModeChoice } from "./WorkModeTabs";

// LinkedIn has no public jobs API and forbids scraping, so instead of fetching
// its jobs we link to its own search, pre-filled from your preferences.
const MAX_TITLES = 3;
const MAX_COUNTRIES = 3;

/** LinkedIn job search: newest first, posted in the past week; `remote` adds the remote filter. */
export function linkedInSearchUrl(title: string, location: string, remote = false): string {
  const params = new URLSearchParams({ keywords: title, location, f_TPR: "r604800", sortBy: "DD" });
  if (remote) params.set("f_WT", "2");
  return `https://www.linkedin.com/jobs/search/?${params}`;
}

/** Searches for the chosen kind of offer: remote, in your country, or in the countries you'd move to. */
export function linkedInLinks(prefs: Preferences, mode: WorkModeChoice) {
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

export function LinkedInCard({ prefs, mode }: { prefs: Preferences | null; mode: WorkModeChoice }) {
  const links = prefs ? linkedInLinks(prefs, mode) : [];
  if (links.length === 0) return null;

  return (
    <Card
      icon={Search}
      title="Also search on LinkedIn"
      description="LinkedIn doesn't let other apps read its jobs, so these open LinkedIn's own search in a new tab (past week, newest first)."
    >
      <div className="flex flex-wrap gap-2">
        {links.map((l) => (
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
    </Card>
  );
}
