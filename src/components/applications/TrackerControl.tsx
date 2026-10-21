"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button, Select, Spinner } from "@/components/ui";
import type { ApplicationJson } from "@/lib/applications";
import { STATUS_LABELS, STATUSES } from "@/lib/applications/status";
import { apiFetch, jsonInit } from "@/lib/fetcher";
import { STATUS_TONES } from "./ApplicationCard";

/** "Save to tracker" on a job page, or its status once tracked. */
export function TrackerControl({ offerId }: { offerId: string }) {
  const [app, setApp] = useState<ApplicationJson | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<ApplicationJson | null>(`/api/jobs/${offerId}/application`)
      .then(setApp)
      .catch((e: Error) => setError(e.message));
  }, [offerId]);

  const run = async (fn: () => Promise<ApplicationJson>) => {
    setBusy(true);
    setError(null);
    try {
      setApp(await fn());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (app === undefined) return <Spinner className="text-slate-400" />;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {app ? (
        <>
          <Select
            aria-label="Application status"
            className={`w-auto py-1.5 text-sm font-medium ${STATUS_TONES[app.status]}`}
            value={app.status}
            disabled={busy}
            onChange={(e) => run(() => apiFetch(`/api/applications/${app.id}`, jsonInit("PATCH", { status: e.target.value })))}
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </Select>
          <Link href="/applications" className="text-sm text-indigo-600 hover:underline">
            Open tracker
          </Link>
        </>
      ) : (
        <Button variant="secondary" disabled={busy} onClick={() => run(() => apiFetch("/api/applications", jsonInit("POST", { offerId })))}>
          {busy && <Spinner />} Save to tracker
        </Button>
      )}
      {error && <span className="text-sm text-red-600">{error}</span>}
    </div>
  );
}
