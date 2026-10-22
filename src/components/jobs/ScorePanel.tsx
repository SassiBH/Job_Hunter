"use client";

import Link from "next/link";
import { Sparkles } from "lucide-react";
import { Alert, Card } from "@/components/ui";
import { timeAgo } from "@/lib/format";
import { ProgressBar } from "./SearchPanel";
import { useBackgroundTask } from "./useBackgroundTask";

/** Progress of the automatic AI scoring that follows each search. Hidden until it has run once. */
export function ScorePanel({ onFinished }: { onFinished: () => void }) {
  const { task, error, running } = useBackgroundTask("/api/score", onFinished);
  if (!task && !error) return null;

  const failed = task?.status === "failed";
  return (
    <Card
      icon={Sparkles}
      title="Match scoring"
      description="After each search, the AI scores your best new matches 0–100. Profile edits mark scores as outdated; they are re-scored on the next search."
    >
      {error && <Alert tone="error">{error}</Alert>}
      {task && (
        <div className="space-y-2">
          {running && <ProgressBar value={task.progress} />}
          <p className="text-sm text-muted">
            {failed ? <span className="text-danger">Scoring failed: {task.error}</span> : task.message}
            {task.finishedAt && <span className="text-faint"> · {timeAgo(task.finishedAt)}</span>}
            {failed && /Profile page/.test(task.error ?? "") && (
              <>
                {" "}
                <Link href="/profile" className="font-medium text-primary underline">
                  Open profile
                </Link>
              </>
            )}
          </p>
        </div>
      )}
    </Card>
  );
}
