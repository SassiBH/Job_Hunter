"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Card, Spinner } from "@/components/ui";
import { apiFetch } from "@/lib/fetcher";
import { timeAgo } from "@/lib/format";
import type { ScoreEstimate } from "@/lib/scoring";
import { ProgressBar } from "./SearchPanel";
import { useBackgroundTask, type TaskJson } from "./useBackgroundTask";

interface ScoreStatus {
  task: TaskJson | null;
  estimate: ScoreEstimate | null;
}

const selectTask = (body: unknown) => (body as ScoreStatus).task;

const usd = (n: number) => (n === 0 ? "free" : n < 0.01 ? "< $0.01" : `$${n.toFixed(2)}`);

export function ScorePanel({ onFinished }: { onFinished: () => void }) {
  const [estimate, setEstimate] = useState<ScoreEstimate | null>(null);

  const refreshEstimate = useCallback(() => {
    apiFetch<ScoreStatus>("/api/score")
      .then((s) => setEstimate(s.estimate))
      .catch(() => setEstimate(null));
  }, []);

  const finished = useCallback(() => {
    refreshEstimate();
    onFinished();
  }, [onFinished, refreshEstimate]);

  const { task, error, starting, running, start } = useBackgroundTask("/api/score", finished, selectTask);

  useEffect(refreshEstimate, [refreshEstimate]);

  const nothingToDo = estimate?.candidates === 0;

  return (
    <Card
      title="Match scoring"
      description={
        estimate
          ? nothingToDo
            ? `All of your top matches are scored (${estimate.alreadyScored} scored for your current profile).`
            : `Claude will score the ${estimate.candidates} best keyword matches not yet scored · estimated ${usd(estimate.estimatedCostUsd)} with ${estimate.model}.`
          : "Claude scores your best keyword matches 0–100 with matched and missing skills."
      }
      actions={
        <Button onClick={start} disabled={running || starting || nothingToDo}>
          {(running || starting) && <Spinner />} {running ? "Scoring…" : `Score top ${estimate?.candidates ?? ""}`.trim()}
        </Button>
      }
    >
      <p className="text-xs text-slate-500">
        Remote jobs you aren&apos;t eligible for and jobs abroad without visa sponsorship are skipped. Edits to your
        profile mark scores as outdated; they are re-scored on the next run.
      </p>
      {error && (
        <div className="mt-3">
          <Alert tone="error">
            {error}{" "}
            {/Profile page/.test(error) && (
              <Link href="/profile" className="font-medium underline">
                Open profile
              </Link>
            )}
          </Alert>
        </div>
      )}
      {task && (
        <div className="mt-3 space-y-2">
          {running && <ProgressBar value={task.progress} />}
          <p className="text-sm text-slate-600">
            {task.status === "failed" ? <span className="text-red-700">Scoring failed: {task.error}</span> : task.message}
            {task.finishedAt && <span className="text-slate-400"> · {timeAgo(task.finishedAt)}</span>}{" "}
            {task.status === "succeeded" && (
              <Link href="/usage" className="text-indigo-600 hover:underline">
                Usage
              </Link>
            )}
          </p>
        </div>
      )}
    </Card>
  );
}
