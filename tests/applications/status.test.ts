import { describe, expect, it } from "vitest";
import { addHistory, appliedAt, enteredAt, type HistoryEntry } from "@/lib/applications/status";

const day = (d: number) => new Date(Date.UTC(2026, 9, d, 12));

describe("application history", () => {
  it("records each status change with its date, ignoring repeats", () => {
    let h: HistoryEntry[] = [];
    h = addHistory(h, "saved", day(1));
    h = addHistory(h, "saved", day(2));
    h = addHistory(h, "applied", day(3));
    h = addHistory(h, "interview", day(10));
    expect(h.map((e) => e.status)).toEqual(["saved", "applied", "interview"]);
    expect(h[1].at).toBe(day(3).toISOString());
  });

  it("applied date is the first move past 'saved' and survives moving back", () => {
    let h: HistoryEntry[] = [];
    expect(appliedAt(h)).toBeNull();
    h = addHistory(h, "saved", day(1));
    expect(appliedAt(h)).toBeNull();
    h = addHistory(h, "applied", day(3));
    h = addHistory(h, "saved", day(4));
    h = addHistory(h, "applied", day(5));
    expect(appliedAt(h)?.toISOString()).toBe(day(3).toISOString());
  });

  it("counts a direct jump to interview as having applied", () => {
    const h = addHistory(addHistory([], "saved", day(1)), "interview", day(2));
    expect(appliedAt(h)?.toISOString()).toBe(day(2).toISOString());
  });

  it("knows when a status was last entered", () => {
    let h = addHistory([], "applied", day(1));
    h = addHistory(h, "interview", day(5));
    h = addHistory(h, "applied", day(6));
    expect(enteredAt(h, "applied")).toBe(day(6).toISOString());
    expect(enteredAt(h, "offer")).toBeNull();
  });
});
