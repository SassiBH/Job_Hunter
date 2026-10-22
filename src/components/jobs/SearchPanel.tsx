"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Alert, Button, Card, Spinner } from "@/components/ui";
import { timeAgo } from "@/lib/format";
import type { SearchDetails, SourceRun } from "@/lib/search/run";
import { useBackgroundTask } from "./useBackgroundTask";

const statusStyle: Record<SourceRun["status"], string> = {
  pending: "text-faint",
  running: "text-primary",
  ok: "text-success",
  failed: "text-danger",
};

/** One line for the collapsed source list: "19 sources · 12 new offers · 2 failed". */
export function runSummary(runs: SourceRun[]): string {
  const active = runs.filter((r) => r.status === "pending" || r.status === "running").length;
  const failed = runs.filter((r) => r.status === "failed").length;
  const added = runs.reduce((sum, r) => sum + (r.status === "ok" ? r.added : 0), 0);
  return [
    `${runs.length} sources`,
    active ? `${active} still searching` : `${added} new ${added === 1 ? "offer" : "offers"}`,
    ...(failed ? [`${failed} failed`] : []),
  ].join(" · ");
}

export function ProgressBar({ value }: { value: number }) {
  return (
    <div
      className="h-2 overflow-hidden rounded-full bg-surface-2"
      role="progressbar"
      aria-valuenow={Math.round(value * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className="h-full bg-primary transition-all" style={{ width: `${Math.max(5, value * 100)}%` }} />
    </div>
  );
}

export function SearchPanel({ onFinished }: { onFinished: () => void }) {
  const { task, error, starting, running, start } = useBackgroundTask<SearchDetails>("/api/search", onFinished);
  const runs = task?.details?.sources ?? [];

  return (
    <Card
      title="Search"
      description={
        task?.details?.query
          ? `Titles: ${task.details.query.titles.join(", ") || "—"} · ${task.details.query.skills.length} skills from your profile`
          : "Fetches offers from every enabled source and keeps the ones that match your profile."
      }
      actions={
        <Button onClick={start} disabled={running || starting}>
          {(running || starting) && <Spinner />} {running ? "Searching…" : "Search now"}
        </Button>
      }
    >
      {error && (
        <Alert tone="error">
          {error}{" "}
          {/Profile page/.test(error) && (
            <Link href="/profile" className="font-medium underline">
              Open profile
            </Link>
          )}
        </Alert>
      )}

      {task && (
        <div className="space-y-3">
          {running && <ProgressBar value={task.progress} />}
          <p className="text-sm text-muted">
            {task.status === "failed" ? (
              <span className="text-danger">Search failed: {task.error}</span>
            ) : (
              task.message
            )}
            {task.finishedAt && <span className="text-faint"> · {timeAgo(task.finishedAt)}</span>}
          </p>

          {runs.length > 0 && (
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium text-fg [&::-webkit-details-marker]:hidden">
                <ChevronRight className="size-4 text-faint transition-transform group-open:rotate-90" aria-hidden />
                {runSummary(runs)}
              </summary>
              <ul className="mt-2 divide-y divide-line rounded-md border border-line text-sm">
                {runs.map((run) => (
                  <li key={run.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2">
                    <span className="font-medium">{run.name}</span>
                    <span className={`flex items-center gap-2 ${statusStyle[run.status]}`}>
                      {run.status === "running" && <Spinner className="size-3" />}
                      {run.status === "ok" && `${run.matched} of ${run.fetched} match · ${run.added} new`}
                      {run.status === "failed" && run.error}
                      {(run.status === "pending" || run.status === "running") && run.status}
                    </span>
                    {run.notes.length > 0 && <span className="w-full text-xs text-warn">{run.notes.join(" · ")}</span>}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </Card>
  );
}

/** Small inline control to re-run classification (e.g. after changing rules). */
export function ClassifyControl({ onFinished }: { onFinished: () => void }) {
  const { task, error, starting, running, start } = useBackgroundTask("/api/classify", onFinished);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
      <Button variant="ghost" className="px-2 py-1 text-xs" onClick={start} disabled={running || starting}>
        {(running || starting) && <Spinner className="size-3" />} Re-run classification
      </Button>
      {error && <span className="text-danger">{error}</span>}
      {task && !error && (
        <span>
          {task.status === "failed" ? <span className="text-danger">{task.error}</span> : task.message}
          {task.finishedAt && ` · ${timeAgo(task.finishedAt)}`}
        </span>
      )}
    </div>
  );
}
