import type { Prisma, Task } from "@/generated/prisma/client";
import { currentUserId } from "@/lib/auth/context";
import { db } from "@/lib/db";

// In-process background tasks. The task row in the database is the source of
// truth for progress; the UI polls /api/tasks/:id. Work runs inside the Next.js
// server process, so this needs `next dev` / `next start` (not serverless).

export interface TaskUpdate {
  progress?: number;
  message?: string;
  details?: unknown;
}

export type Reporter = (update: TaskUpdate) => Promise<void>;

export interface TaskOutcome {
  message: string;
  details?: unknown;
}

// Survives dev hot reloads, so a reload doesn't orphan running tasks.
const globalForTasks = globalThis as unknown as { runningTasks?: Set<string> };
const running = (globalForTasks.runningTasks ??= new Set<string>());

const INTERRUPTED = "Interrupted: the server restarted while this task was running. Start it again.";

/** Mark a task that the database says is running, but this process isn't running, as failed. */
async function failIfOrphaned(task: Task): Promise<Task> {
  if ((task.status === "running" || task.status === "queued") && !running.has(task.id)) {
    return db.task.update({
      where: { id: task.id },
      data: { status: "failed", error: INTERRUPTED, finishedAt: new Date() },
    });
  }
  return task;
}

export async function getTask(id: string): Promise<Task | null> {
  // Only the signed-in user's own tasks.
  const task = await db.task.findFirst({ where: { id, userId: currentUserId() } });
  return task ? failIfOrphaned(task) : null;
}

export async function latestTask(type: string): Promise<Task | null> {
  const task = await db.task.findFirst({ where: { type, userId: currentUserId() }, orderBy: { createdAt: "desc" } });
  return task ? failIfOrphaned(task) : null;
}

/**
 * Start `work` in the background, unless a task of the same type is already
 * running for this user, in which case that task is returned instead. The work
 * keeps the user's request context (AsyncLocalStorage follows the promise).
 */
export async function startTask(
  type: string,
  work: (report: Reporter) => Promise<TaskOutcome>,
): Promise<{ task: Task; alreadyRunning: boolean }> {
  const current = await latestTask(type);
  if (current && current.status === "running") return { task: current, alreadyRunning: true };

  const task = await db.task.create({
    data: { type, userId: currentUserId(), status: "running", startedAt: new Date(), message: "Starting…" },
  });
  running.add(task.id);

  // Serialize writes so a slow update can't overwrite a newer one.
  let writes = Promise.resolve();
  const enqueue = (data: Prisma.TaskUpdateInput) => {
    writes = writes
      .then(() => db.task.update({ where: { id: task.id }, data }))
      .then(
        () => undefined,
        (error) => console.error(`Task ${task.id}: failed to save progress`, error),
      );
    return writes;
  };

  const report: Reporter = (update) =>
    enqueue({
      ...(update.progress !== undefined && { progress: Math.max(0, Math.min(1, update.progress)) }),
      ...(update.message !== undefined && { message: update.message }),
      ...(update.details !== undefined && { details: update.details as Prisma.InputJsonValue }),
    });

  void work(report)
    .then((outcome) =>
      enqueue({
        status: "succeeded",
        progress: 1,
        message: outcome.message,
        ...(outcome.details !== undefined && { details: outcome.details as Prisma.InputJsonValue }),
        finishedAt: new Date(),
      }),
    )
    .catch((error: unknown) => {
      console.error(`Task ${task.id} (${type}) failed`, error);
      return enqueue({
        status: "failed",
        error: error instanceof Error ? error.message : String(error),
        finishedAt: new Date(),
      });
    })
    .finally(() => running.delete(task.id));

  return { task, alreadyRunning: false };
}
