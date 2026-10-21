"use client";

import { useEffect, useState } from "react";
import type { Task } from "@/generated/prisma/browser";
import { apiFetch } from "@/lib/fetcher";

export type TaskJson<D = unknown> = Omit<Task, "createdAt" | "startedAt" | "finishedAt" | "details"> & {
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  details: D | null;
};

const POLL_MS = 1500;

const isActive = (t: { status: string } | null) => t?.status === "running" || t?.status === "queued";

/**
 * Track a background task behind `endpoint` (GET = latest task, POST = start one).
 * Polls /api/tasks/:id while it runs and calls `onFinished` when it ends.
 */
export function useBackgroundTask<D = unknown>(
  endpoint: string,
  onFinished?: () => void,
  /** Where the task is in the GET response; pass a stable (module-level) function. */
  selectTask: (body: unknown) => TaskJson<D> | null = (body) => body as TaskJson<D> | null,
) {
  const [task, setTask] = useState<TaskJson<D> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  // Pick up the latest task, including one still running from before a reload.
  useEffect(() => {
    apiFetch<unknown>(endpoint)
      .then((body) => setTask(selectTask(body)))
      .catch((e: Error) => setError(e.message));
    // selectTask is expected to be stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endpoint]);

  // While the task runs, poll it; each update schedules the next poll.
  useEffect(() => {
    if (!task || !isActive(task)) return;
    const timer = setTimeout(async () => {
      try {
        const next = await apiFetch<TaskJson<D>>(`/api/tasks/${task.id}`);
        setTask(next);
        if (!isActive(next)) onFinished?.();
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
      const { task: started } = await apiFetch<{ task: TaskJson<D> }>(endpoint, { method: "POST" });
      setTask(started);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setStarting(false);
    }
  };

  return { task, error, starting, running: isActive(task), start };
}
