import { beforeEach, describe, expect, it, vi } from "vitest";
import type { JobSource, NormalizedJob } from "@/lib/sources/types";
import type { SearchDetails } from "@/lib/search/run";

// runSearch writes through storeJobs; replace it so the test needs no database.
const storeJobs = vi.fn(async (jobs: NormalizedJob[]) => ({ added: jobs.length, updated: 0 }));
vi.mock("@/lib/search/store", () => ({ storeJobs: (jobs: NormalizedJob[]) => storeJobs(jobs) }));
vi.mock("@/lib/db", () => ({ db: {} }));

const { runSearch } = await import("@/lib/search/run");

const makeJob = (title: string, tags: string[] = []): NormalizedJob => ({
  source: "fake",
  externalId: title,
  title,
  company: "Co",
  location: "Remote",
  description: "",
  url: "https://example.test",
  postedAt: null,
  tags,
  jobTypes: [],
  salaryText: null,
  salaryMin: null,
  salaryMax: null,
  salaryCurrency: null,
  remoteHint: null,
  visaHint: null,
  raw: null,
});

const source = (id: string, fetchJobs: JobSource["fetchJobs"]): JobSource => ({
  id,
  name: id.toUpperCase(),
  homepage: "https://example.test",
  category: "remote",
  disabledReason: () => null,
  fetchJobs,
});

const query = { titles: ["Frontend Developer"], skills: ["React", "TypeScript"] };

const fakeRank = vi.fn(async () => 0);
const fakeClassify = vi.fn(async () => ({ total: 2, classified: 2, claudeCalls: 0, claudeSkipped: 0, claudeErrors: [] }));

describe("runSearch", () => {
  beforeEach(() => {
    storeJobs.mockClear();
  });

  it("filters, stores and reports per-source results; one failing source doesn't stop the rest", async () => {
    const reports: unknown[] = [];
    const outcome = await runSearch(query, async (u) => void reports.push(u), [
      source("good", async () => [makeJob("Frontend Developer"), makeJob("Accountant"), makeJob("UI Dev", ["react", "typescript"])]),
      source("bad", async () => {
        throw new Error("HTTP 503");
      }),
    ], fakeClassify, fakeRank);

    expect(storeJobs).toHaveBeenCalledTimes(1);
    expect(storeJobs.mock.calls[0][0].map((j) => j.title)).toEqual(["Frontend Developer", "UI Dev"]);

    const details = outcome.details as SearchDetails;
    expect(details.sources).toMatchObject([
      { id: "good", status: "ok", fetched: 3, matched: 2, added: 2 },
      { id: "bad", status: "failed", error: "HTTP 503" },
    ]);
    expect(outcome.message).toBe("Found 2 matching offers (2 new) from 1 source; 1 failed. Classified 2 offers.");
    expect(fakeClassify).toHaveBeenCalledWith(expect.any(Function), [0.7, 1]);
    expect(reports.length).toBeGreaterThan(2);
  });

  it("keeps the fetch results when classification fails", async () => {
    const outcome = await runSearch(
      query,
      async () => {},
      [source("good", async () => [makeJob("Frontend Developer")])],
      async () => {
        throw new Error("db locked");
      },
      fakeRank,
    );
    expect(outcome.message).toMatch(/^Found 1 matching offers .* Classification failed: db locked$/);
  });

  it("fails the task when every source fails", async () => {
    await expect(
      runSearch(query, async () => {}, [
        source("a", async () => {
          throw new Error("down");
        }),
      ]),
    ).rejects.toThrow(/Every source failed: A: down/);
  });
});
