import { describe, expect, it, vi } from "vitest";
import { combos, searchCountries, searchTerms } from "@/lib/sources/query";
import { fakeContext } from "../helpers";

// Keyed sources read their settings from env; give them fake values.
vi.mock("@/lib/env", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/env")>();
  return {
    ...actual,
    env: {
      ...actual.env,
      ADZUNA_APP_ID: "id123",
      ADZUNA_APP_KEY: "secret-key",
      JOOBLE_API_KEY: "jooble-secret",
      RAPIDAPI_KEY: "rapid-secret",
      GREENHOUSE_BOARDS: ["acme", "missing"],
      LEVER_BOARDS: ["globex"],
    },
  };
});

const { weworkremotely } = await import("@/lib/sources/weworkremotely");
const { himalayas } = await import("@/lib/sources/himalayas");
const { greenhouse } = await import("@/lib/sources/greenhouse");
const { lever } = await import("@/lib/sources/lever");
const { adzuna } = await import("@/lib/sources/adzuna");
const { jooble } = await import("@/lib/sources/jooble");
const { jsearch } = await import("@/lib/sources/jsearch");

const query = { titles: ["Frontend Developer"], skills: ["React"], countries: ["TN", "DE", "NL"] };

describe("query helpers", () => {
  it("searches titles, or top skills when there are none, and caps them", () => {
    expect(searchTerms({ titles: ["A", "B", "C", "D"], skills: [] }, 3)).toEqual(["A", "B", "C"]);
    expect(searchTerms({ titles: [], skills: ["React", "TypeScript", "SQL"] }, 3)).toEqual(["React TypeScript"]);
    expect(searchCountries(query, 2, new Set(["DE", "NL"]))).toEqual(["DE", "NL"]);
    expect(combos(["a"], [1, 2])).toEqual([["a", 1], ["a", 2]]);
  });
});

describe("We Work Remotely (RSS)", () => {
  const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>WWR</title>
<item>
  <title>Acme Corp: Senior Frontend Developer</title>
  <region>Anywhere in the World</region><country></country><skills>React, TypeScript</skills>
  <category>Programming</category><type>Full-Time</type>
  <description>&lt;p&gt;Build &lt;strong&gt;UIs&lt;/strong&gt; &amp;amp; more.&lt;/p&gt;</description>
  <pubDate>Wed, 21 Oct 2026 20:58:30 +0000</pubDate>
  <guid>https://weworkremotely.com/remote-jobs/acme-senior-frontend</guid>
  <link>https://weworkremotely.com/remote-jobs/acme-senior-frontend</link>
</item>
<item>
  <title>Beta: Backend Engineer</title>
  <region>Europe Only</region><country>🇩🇪 Germany, and 🇳🇱 Netherlands</country>
  <description>Go</description>
  <link>https://weworkremotely.com/remote-jobs/beta-backend</link>
</item>
</channel></rss>`;

  it("parses items, splits company from title and keeps country restrictions", async () => {
    const { ctx } = fakeContext({ "https://weworkremotely.com/remote-jobs.rss": rss });
    const jobs = await weworkremotely.fetchJobs(query, ctx);
    expect(jobs).toHaveLength(2);
    expect(jobs[0]).toMatchObject({
      company: "Acme Corp",
      title: "Senior Frontend Developer",
      location: "Worldwide",
      description: "Build UIs & more.",
      tags: ["React", "TypeScript", "Programming"],
      jobTypes: ["Full-Time"],
      remoteHint: true,
    });
    expect(jobs[0].postedAt?.toISOString()).toBe("2026-10-21T20:58:30.000Z");
    expect(jobs[1].location).toBe("Germany, Netherlands");
  });
});

describe("Himalayas", () => {
  it("searches per title and maps restrictions into the location", async () => {
    const url = "https://himalayas.app/jobs/api/search?q=Frontend%20Developer&limit=20";
    const { ctx, requests } = fakeContext({
      [url]: {
        jobs: [
          { guid: "https://himalayas.app/j/1", title: "Frontend Dev", companyName: "Acme", locationRestrictions: ["India"], timezoneRestrictions: [5.5], pubDate: 1792617863, description: "<p>Hi</p>", seniority: ["Senior"], categories: ["Frontend-Developer"], minSalary: 50000, maxSalary: 70000, currency: "USD" },
          { guid: "https://himalayas.app/j/2", title: "UI Dev", companyName: "Beta", locationRestrictions: [], timezoneRestrictions: [1, 2] },
          { guid: "https://himalayas.app/j/3", title: "Anywhere Dev", companyName: "Gamma" },
          { title: "broken" },
        ],
      },
    });
    const jobs = await himalayas.fetchJobs(query, ctx);
    expect(requests).toHaveLength(1);
    expect(jobs.map((j) => j.location)).toEqual(["India", "UTC+1, UTC+2", "Worldwide"]);
    expect(jobs[0]).toMatchObject({ tags: ["Senior", "Frontend Developer"], salaryMin: 50000, salaryCurrency: "USD", url: "https://himalayas.app/j/1" });
  });
});

describe("Greenhouse and Lever boards", () => {
  it("reads each configured Greenhouse board and keeps going when one fails", async () => {
    const { ctx, logs } = fakeContext({
      "https://boards-api.greenhouse.io/v1/boards/acme/jobs?content=true": {
        jobs: [
          { id: 1, title: "Frontend Developer", absolute_url: "https://job-boards.greenhouse.io/acme/jobs/1", company_name: "Acme", location: { name: "Remote, France" }, content: "&lt;p&gt;Join us&lt;/p&gt;", first_published: "2026-10-02T11:31:50-04:00", departments: [{ name: "Engineering" }] },
          { id: 2, title: "Office Manager", absolute_url: "https://job-boards.greenhouse.io/acme/jobs/2", location: { name: "Berlin" } },
        ],
      },
    });
    const jobs = await greenhouse.fetchJobs(query, ctx);
    expect(jobs.map((j) => [j.externalId, j.location, j.remoteHint])).toEqual([
      ["acme:1", "Remote, France", true],
      ["acme:2", "Berlin", null],
    ]);
    expect(jobs[0]).toMatchObject({ description: "Join us", tags: ["Engineering"] });
    expect(jobs[1].company).toBe("Acme");
    expect(logs.join()).toMatch(/Greenhouse "missing"/);
  });

  it("maps Lever postings, workplace type and country", async () => {
    const { ctx } = fakeContext({
      "https://api.lever.co/v0/postings/globex?mode=json": [
        {
          id: "abc",
          text: "Art Director - Mexico",
          hostedUrl: "https://jobs.lever.co/globex/abc",
          createdAt: 1791566108174,
          country: "MX",
          workplaceType: "hybrid",
          descriptionPlain: "Intro.",
          lists: [{ text: "What You'll Do", content: "<li>Design</li><li>Lead</li>" }],
          categories: { location: "Mexico City", commitment: "Permanent", team: "Marketing" },
        },
      ],
    });
    const [job] = await lever.fetchJobs(query, ctx);
    expect(job).toMatchObject({
      company: "Globex",
      // The country name is only added when the location doesn't already contain it.
      location: "Mexico City",
      remoteHint: false,
      jobTypes: ["Permanent"],
      tags: ["Marketing"],
    });
    expect(job.description).toBe("Intro.\n\nWhat You'll Do\n• Design\n• Lead");
  });
});

describe("keyed sources keep their keys out of cache keys", () => {
  it("Adzuna: one request per title and supported country; no key in the cache key", async () => {
    const results = (cc: string) => ({
      results: [
        { id: `${cc}1`, title: "<strong>Frontend</strong> Developer", redirect_url: `https://www.adzuna.${cc}/r/1`, company: { display_name: "Acme" }, location: { display_name: "Berlin" }, description: "Snippet…", created: "2026-10-20T10:00:00Z", salary_min: 60000, salary_max: 70000, salary_is_predicted: "0", contract_time: "full_time" },
        { id: `${cc}2`, title: "Predicted", redirect_url: "https://x", salary_min: 50000, salary_is_predicted: "1" },
      ],
    });
    const { ctx, requests } = fakeContext({
      "adzuna:de:what=Frontend+Developer&results_per_page=50&content-type=application%2Fjson": results("de"),
      "adzuna:nl:what=Frontend+Developer&results_per_page=50&content-type=application%2Fjson": results("nl"),
    });
    const jobs = await adzuna.fetchJobs(query, ctx); // TN has no Adzuna board: skipped
    expect(requests.map((r) => r.options.cacheKey)).toEqual([
      "adzuna:de:what=Frontend+Developer&results_per_page=50&content-type=application%2Fjson",
      "adzuna:nl:what=Frontend+Developer&results_per_page=50&content-type=application%2Fjson",
    ]);
    expect(requests[0].url).toContain("app_key=secret-key");
    expect(requests.every((r) => !r.options.cacheKey?.includes("secret"))).toBe(true);
    expect(jobs[0]).toMatchObject({ title: "Frontend Developer", location: "Berlin, Germany", salaryCurrency: "EUR", jobTypes: ["Full-time"] });
    // Adzuna's own salary estimate isn't shown as the employer's salary.
    expect(jobs[1]).toMatchObject({ salaryMin: null, salaryCurrency: null });
  });

  it("Jooble: POSTs keywords and location; key only in the URL", async () => {
    const body = (location: string) => JSON.stringify({ keywords: "Frontend Developer", location });
    const response = { totalCount: 1, jobs: [{ id: 7, title: "Frontend <b>Developer</b>", link: "https://jooble.org/desc/7", company: "Acme", location: "Tunis", snippet: "&nbsp;React...", salary: "3000 TND", type: "Full-time", updated: "2026-10-20T00:00:00.0000000" }] };
    const { ctx, requests } = fakeContext({
      [`jooble:${body("Tunisia")}`]: response,
      [`jooble:${body("Germany")}`]: { jobs: [] },
      [`jooble:${body("Netherlands")}`]: { jobs: [] },
    });
    const jobs = await jooble.fetchJobs(query, ctx);
    expect(requests[0].url).toBe("https://jooble.org/api/jooble-secret");
    expect(requests[0].options.body).toEqual({ keywords: "Frontend Developer", location: "Tunisia" });
    expect(jobs).toEqual([expect.objectContaining({ title: "Frontend Developer", location: "Tunis, Tunisia", salaryText: "3000 TND", description: "React..." })]);
  });

  it("JSearch: sends the RapidAPI headers and maps remote flag and yearly salary", async () => {
    const { ctx, requests } = fakeContext({
      "https://jsearch.p.rapidapi.com/search?query=Frontend+Developer+in+Tunisia&page=1&num_pages=1&date_posted=month&country=tn": {
        data: [{ job_id: "j1", job_title: "Frontend Developer", employer_name: "Acme", job_apply_link: "https://acme.test/apply", job_description: "Build things", job_is_remote: true, job_country: "TN", job_city: "Tunis", job_min_salary: 40000, job_max_salary: 50000, job_salary_currency: "EUR", job_salary_period: "YEAR", job_posted_at_datetime_utc: "2026-10-19T08:00:00.000Z" }],
      },
      "https://jsearch.p.rapidapi.com/search?query=Frontend+Developer+in+Germany&page=1&num_pages=1&date_posted=month&country=de": {
        data: [{ job_id: "j2", job_title: "Dev", job_apply_link: "https://x", job_min_salary: 30, job_max_salary: 40, job_salary_currency: "EUR", job_salary_period: "HOUR" }],
      },
    });
    const jobs = await jsearch.fetchJobs(query, ctx);
    expect(requests[0].options.headers).toEqual({ "X-RapidAPI-Key": "rapid-secret", "X-RapidAPI-Host": "jsearch.p.rapidapi.com" });
    expect(requests[0].url).not.toContain("rapid-secret");
    expect(jobs[0]).toMatchObject({ location: "Tunis, Tunisia", remoteHint: true, salaryMin: 40000, salaryCurrency: "EUR" });
    expect(jobs[1]).toMatchObject({ salaryMin: null, salaryText: "30–40 EUR per hour" });
  });
});
