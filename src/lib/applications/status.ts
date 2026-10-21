// Application status and history: pure functions, no database.

export const STATUSES = ["saved", "applied", "interview", "offer", "rejected"] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABELS: Record<Status, string> = {
  saved: "Saved",
  applied: "Applied",
  interview: "Interview",
  offer: "Offer",
  rejected: "Rejected",
};

export interface HistoryEntry {
  status: Status;
  at: string; // ISO date-time
}

/** Append a status change; a repeat of the current status is not recorded. */
export function addHistory(history: HistoryEntry[], status: Status, at = new Date()): HistoryEntry[] {
  if (history.at(-1)?.status === status) return history;
  return [...history, { status, at: at.toISOString() }];
}

/**
 * The date you applied: the first time the status reached "applied" or a later
 * stage. Moving back to "saved" afterwards doesn't erase it.
 */
export function appliedAt(history: HistoryEntry[]): Date | null {
  const first = history.find((h) => h.status !== "saved");
  return first ? new Date(first.at) : null;
}

/** When a status was (last) entered, for showing "Interview since 3 days ago". */
export function enteredAt(history: HistoryEntry[], status: Status): string | null {
  for (let i = history.length - 1; i >= 0; i--) if (history[i].status === status) return history[i].at;
  return null;
}
