"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Alert, Button, Card, Spinner } from "@/components/ui";
import type { Task } from "@/generated/prisma/browser";
import { apiFetch } from "@/lib/fetcher";
import { timeAgo } from "@/lib/format";
import type { SearchDetails, SourceRun } from "@/lib/search/run";

type TaskJson = Omit<Task, "createdAt" | "startedAt" | "finishedAt" | "details"> & {
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  details: SearchDetails | null;
};

const POLL_MS = 1500;

const statusStyle: Record<SourceRun["status"], string> = {
  pending: "text-slate-400",
  running: "text-indigo-600",
  ok: "text-emerald-600",
  failed: "text-red-600",
};

export function SearchPanel({ onFinished }: { onFinished: () => void }) {
  const [task, setTask] = useState<TaskJson | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  // Pick up the latest search, including one still running from before a reload.
  useEffect(() => {
    apiFetch<TaskJson | null>("/api/search")
      .then(setTask)
      .catch((e: Error) => setError(e.message));
  }, []);

  // While the task runs, poll it; each update schedules the next poll.
  useEffect(() => {
    if (!task || (task.status !== "running" && task.status !== "queued")) return;
    const timer = setTimeout(async () => {
      try {
        const next = await apiFetch<TaskJson>(`/api/tasks/${task.id}`);
        setTask(next);
        if (next.status !== "running" && next.status !== "queued") onFinished();
      } catch (e) {
        setError((e as Error).message);
      }
    }, POLL_MS);
    return () => clearTimeout(timer);
  }, [task, onFinished]);

  const start = async () => {
    setStarting(true);
    setError(null);
    try {
      const { task: started } = await apiFetch<{ task: TaskJson }>("/api/search", { method: "POST" });
      setTask(started);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setStarting(false);
    }
  };

  const running = task?.status === "running";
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
          {running && (
            <div className="h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={Math.round(task.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full bg-indigo-500 transition-all" style={{ width: `${Math.max(5, task.progress * 100)}%` }} />
            </div>
          )}
          <p className="text-sm text-slate-600">
            {task.status === "failed" ? (
              <span className="text-red-700">Search failed: {task.error}</span>
            ) : (
              task.message
            )}
            {task.finishedAt && <span className="text-slate-400"> · {timeAgo(task.finishedAt)}</span>}
          </p>

          {runs.length > 0 && (
            <ul className="divide-y divide-slate-100 rounded-md border border-slate-200 text-sm">
              {runs.map((run) => (
                <li key={run.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2">
                  <span className="font-medium">{run.name}</span>
                  <span className={`flex items-center gap-2 ${statusStyle[run.status]}`}>
                    {run.status === "running" && <Spinner className="size-3" />}
                    {run.status === "ok" &&
                      `${run.matched} of ${run.fetched} match · ${run.added} new`}
                    {run.status === "failed" && run.error}
                    {(run.status === "pending" || run.status === "running") && run.status}
                  </span>
                  {run.notes.length > 0 && (
                    <span className="w-full text-xs text-amber-700">{run.notes.join(" · ")}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
}
