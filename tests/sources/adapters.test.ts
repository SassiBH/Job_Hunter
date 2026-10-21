import { describe, expect, it } from "vitest";
import { arbeitnow } from "@/lib/sources/arbeitnow";
import { remoteok } from "@/lib/sources/remoteok";
import { remotive } from "@/lib/sources/remotive";
import { SourceFormatError } from "@/lib/sources/types";
import { arbeitnowResponses, remoteOkFeed, remotiveFeed } from "../fixtures/sources";
import { emptyQuery, fakeContext } from "../helpers";

describe("Remotive adapter", () => {
  const url = "https://remotive.com/api/remote-jobs";

  it("normalizes listings and skips malformed ones", async () => {
    const { ctx, logs } = fakeContext({ [url]: remotiveFeed });
    const jobs = await remotive.fetchJobs(emptyQuery, ctx);

    expect(jobs).toHaveLength(2);
    expect(logs[0]).toMatch(/skipped 1/);
    const [job] = jobs;
    expect(job).toMatchObject({
      source: "remotive",
      externalId: "101",
      title: "Senior Frontend Developer",
      company: "Acme Remote",
      location: "Europe, UTC-1 to UTC+3",
      url: "https://remotive.com/remote-jobs/software-development/frontend-developer-101",
      tags: ["react", "Typescript"],
      jobTypes: ["Full-time"],
      salaryText: "$90k - $110k",
      remoteHint: true,
      visaHint: null,
    });
    expect(job.description).toBe("We build things & more.\n\n• React\n• TypeScript");
    // No time zone in the feed: treated as UTC.
    expect(job.postedAt?.toISOString()).toBe("2026-10-17T16:04:29.000Z");
  });

  it("defaults an empty location to Worldwide", async () => {
    const { ctx } = fakeContext({ [url]: remotiveFeed });
    const jobs = await remotive.fetchJobs(emptyQuery, ctx);
    expect(jobs[1].location).toBe("Worldwide");
    expect(jobs[1].salaryText).toBeNull();
  });

  it("caches for 6 hours to respect Remotive's request limit", async () => {
    const { ctx, requests } = fakeContext({ [url]: remotiveFeed });
    await remotive.fetchJobs(emptyQuery, ctx);
    expect(requests).toHaveLength(1);
    expect(requests[0].options.ttlMs).toBe(6 * 60 * 60 * 1000);
  });

  it("throws a format error when the payload changes", async () => {
    const { ctx } = fakeContext({ [url]: { results: [] } });
    await expect(remotive.fetchJobs(emptyQuery, ctx)).rejects.toBeInstanceOf(SourceFormatError);
  });
});

describe("Remote OK adapter", () => {
  const url = "https://remoteok.com/api";

  it("skips the legal notice and normalizes jobs", async () => {
    const { ctx } = fakeContext({ [url]: remoteOkFeed });
    const jobs = await remoteok.fetchJobs(emptyQuery, ctx);
    expect(jobs.map((j) => j.externalId)).toEqual(["1", "2"]);
    expect(jobs[0]).toMatchObject({
      title: "Sr React Native Developer",
      company: "Somnio Software",
      location: "New York, United States",
      salaryMin: null,
      salaryMax: null,
      salaryCurrency: null,
      remoteHint: true,
    });
    expect(jobs[1]).toMatchObject({ location: "Ciudad de México, Mexico", salaryMin: 120000, salaryMax: 150000, salaryCurrency: "USD" });
  });

  it("repairs double-encoded UTF-8 in descriptions", async () => {
    const { ctx } = fakeContext({ [url]: remoteOkFeed });
    const [job] = await remoteok.fetchJobs(emptyQuery, ctx);
    expect(job.description).toBe("Qué es Deazy\nDesarrollo – remoto");
  });

  it("throws a format error when the payload is not an array", async () => {
    const { ctx } = fakeContext({ [url]: { error: "blocked" } });
    await expect(remoteok.fetchJobs(emptyQuery, ctx)).rejects.toBeInstanceOf(SourceFormatError);
  });
});

describe("Arbeitnow adapter", () => {
  it("follows pagination and marks visa-feed jobs", async () => {
    const { ctx, requests } = fakeContext(arbeitnowResponses);
    const jobs = await arbeitnow.fetchJobs(emptyQuery, ctx);
    const byId = Object.fromEntries(jobs.map((j) => [j.externalId, j]));

    expect(requests.map((r) => r.url)).toEqual([
      "https://www.arbeitnow.com/api/job-board-api?page=1&visa_sponsorship=true",
      "https://www.arbeitnow.com/api/job-board-api?page=2&visa_sponsorship=true",
      "https://www.arbeitnow.com/api/job-board-api?page=1",
    ]);
    expect(Object.keys(byId).sort()).toEqual(["plain-job", "shared-job", "visa-job-1", "visa-job-2"]);
    expect(byId["visa-job-1"].visaHint).toBe(true);
    // Present in both feeds: the visa feed wins.
    expect(byId["shared-job"].visaHint).toBe(true);
    expect(byId["plain-job"].visaHint).toBeNull();
  });

  it("maps remote flag, dates and empty locations", async () => {
    const { ctx, logs } = fakeContext(arbeitnowResponses);
    const jobs = await arbeitnow.fetchJobs(emptyQuery, ctx);
    const plain = jobs.find((j) => j.externalId === "plain-job")!;
    const visa = jobs.find((j) => j.externalId === "visa-job-1")!;
    expect(plain).toMatchObject({ remoteHint: true, location: "Remote" });
    expect(visa).toMatchObject({ remoteHint: false, location: "Berlin", jobTypes: ["Full-time permanent"] });
    expect(visa.postedAt?.toISOString()).toBe(new Date(1792610411 * 1000).toISOString());
    expect(logs.join()).toMatch(/skipped 1/);
  });
});
