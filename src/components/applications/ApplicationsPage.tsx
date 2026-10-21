"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Alert, Spinner } from "@/components/ui";
import type { ApplicationJson } from "@/lib/applications";
import { STATUS_LABELS, STATUSES, type Status } from "@/lib/applications/status";
import { apiFetch } from "@/lib/fetcher";
import { ApplicationCard } from "./ApplicationCard";

export function ApplicationsPage() {
  const [apps, setApps] = useState<ApplicationJson[] | null>(null);
  const [filter, setFilter] = useState<Status | "all">("all");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ applications: ApplicationJson[] }>("/api/applications")
      .then((r) => setApps(r.applications))
      .catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <Alert tone="error">{error}</Alert>;
  if (!apps) {
    return (
      <p className="flex items-center gap-2 text-sm text-slate-500">
        <Spinner /> Loading…
      </p>
    );
  }

  const counts = Object.fromEntries(STATUSES.map((s) => [s, apps.filter((a) => a.status === s).length])) as Record<Status, number>;
  const shown = (filter === "all" ? apps : apps.filter((a) => a.status === filter)).sort(
    (a, b) => STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status) || b.updatedAt.localeCompare(a.updatedAt),
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Applications</h1>
        <p className="mt-1 text-sm text-slate-500">
          Track offers from saved to offer. Marking one as Applied attaches the latest cover letter and resume, so you
          keep what you sent.
        </p>
      </div>

      <div className="-mx-1 flex gap-1 overflow-x-auto" role="tablist">
        {(["all", ...STATUSES] as const).map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={filter === s}
            onClick={() => setFilter(s)}
            className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm ${
              filter === s ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {s === "all" ? "All" : STATUS_LABELS[s]} <span className="opacity-70">({s === "all" ? apps.length : counts[s]})</span>
          </button>
        ))}
      </div>

      {apps.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
          Nothing tracked yet. Open a job and click{" "}
          <Link href="/jobs" className="font-medium text-indigo-600 hover:underline">
            Save to tracker
          </Link>
          .
        </p>
      ) : shown.length === 0 ? (
        <p className="text-sm text-slate-500">No applications with this status.</p>
      ) : (
        <ul className="space-y-3">
          {shown.map((app) => (
            <ApplicationCard
              key={app.id}
              app={app}
              onChange={(updated) => setApps((list) => (list ?? []).map((a) => (a.id === updated.id ? updated : a)))}
              onRemove={(id) => setApps((list) => (list ?? []).filter((a) => a.id !== id))}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
