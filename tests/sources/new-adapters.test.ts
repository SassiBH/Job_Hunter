import { describe, expect, it, vi } from "vitest";
import { fakeContext } from "../helpers";

vi.mock("@/lib/env", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/env")>();
  return {
    ...actual,
    env: { ...actual.env, ASHBY_BOARDS: ["ramp", "missing"], RECRUITEE_BOARDS: ["bunq"], SMARTRECRUITERS_COMPANIES: ["BoschGroup"] },
  };
});

const { jobicy } = await import("@/lib/sources/jobicy");
const { workingnomads } = await import("@/lib/sources/workingnomads");
const { landingjobs } = await import("@/lib/sources/landingjobs");
const { ashby } = await import("@/lib/sources/ashby");
const { recruitee } = await import("@/lib/sources/recruitee");
const { smartrecruiters } = await import("@/lib/sources/smartrecruiters");

const query = { titles: ["Backend Developer"], skills: ["Python"] };

describe("Jobicy", () => {
  it("searches each title and keeps yearly salaries as numbers", async () => {
    const { ctx } = fakeContext({
      "https://jobicy.com/api/v2/remote-jobs?count=50&tag=Backend%20Developer": {
        jobs: [
          { id: 1, url: "https://jobicy.com/jobs/1-dev", jobTitle: "Backend Developer", companyName: "Acme &amp; Co", jobIndustry: ["Programming"], jobType: ["Full-Time"], jobGeo: "Anywhere", jobLevel: "Senior", jobDescription: "<p>Build APIs</p>", pubDate: "2026-10-21T18:39:49+00:00", salaryMin: 90000, salaryMax: 120000, salaryCurrency: "USD", salaryPeriod: "yearly" },
          { id: 2, url: "https://jobicy.com/jobs/2-dev", jobTitle: "Contract Dev", companyName: "Globex", jobGeo: "EMEA", jobLevel: "Any", jobExcerpt: "Short", salaryMin: 50, salaryMax: 70, salaryCurrency: "USD", salaryPeriod: "hourly" },
          { id: 3, jobTitle: "Broken" },
        ],
      },
    });
    const jobs = await jobicy.fetchJobs(query, ctx);
    expect(jobs).toHaveLength(2);
    expect(jobs[0]).toMatchObject({ company: "Acme & Co", location: "Anywhere", description: "Build APIs", tags: ["Programming", "Senior"], salaryMin: 90000, salaryCurrency: "USD", remoteHint: true });
    expect(jobs[1]).toMatchObject({ salaryMin: null, salaryText: "50–70 USD per hour", tags: [] });
  });
});

describe("Working Nomads", () => {
  it("maps the feed and takes the id from the URL", async () => {
    const { ctx } = fakeContext({
      "https://www.workingnomads.com/api/exposed_jobs/": [
        { url: "https://www.workingnomads.com/job/go/1960693/", title: "Senior Angular Developer", description: "<p>Hi</p>", company_name: "Lemon.io", category_name: "Development", tags: "angular,typescript", location: "Europe, LATAM", pub_date: "2026-10-21T14:06:17-04:00" },
      ],
    });
    const [job] = await workingnomads.fetchJobs(query, ctx);
    expect(job).toMatchObject({ externalId: "1960693", location: "Europe, LATAM", tags: ["Development", "angular", "typescript"], remoteHint: true });
    expect(job.postedAt?.toISOString()).toBe("2026-10-21T18:06:17.000Z");
  });
});

describe("Landing.jobs", () => {
  it("pages until a short page, reads the company from the URL and states relocation in the text", async () => {
    const page = (offset: number, items: unknown[]) => ({ [`https://landing.jobs/api/v1/jobs?limit=50&offset=${offset}`]: items });
    const job = (id: number) => ({ id, title: `Job ${id}`, url: `https://landing.jobs/at/acme-labs/job-${id}`, role_description: "<p>Role</p>", main_requirements: "<ul><li>Java</li></ul>", relocation_paid: id === 1, remote: false, type: "Full-time", tags: ["Java"], locations: [{ city: "Lisbon", country_code: "PT" }], currency_code: "EUR", gross_salary_low: 50000, gross_salary_high: 67000, published_at: "2025-02-26T09:38:38.127Z" });
    const { ctx, requests } = fakeContext({ ...page(0, Array.from({ length: 50 }, (_, i) => job(i + 1))), ...page(50, [job(51)]) });
    const jobs = await landingjobs.fetchJobs(query, ctx);
    expect(requests).toHaveLength(2);
    expect(jobs).toHaveLength(51);
    expect(jobs[0]).toMatchObject({ company: "Acme Labs", location: "Lisbon, PT", tags: ["Java", "Relocation paid"], salaryMin: 50000, salaryCurrency: "EUR", remoteHint: false });
    expect(jobs[0].description).toBe("Role\n\nRequirements\n• Java\n\nRelocation package: the company pays for relocation.");
    expect(jobs[1].tags).toEqual(["Java"]);
  });
});

describe("Ashby, Recruitee and SmartRecruiters boards", () => {
  it("maps Ashby jobs, skips unlisted ones and keeps going when a board fails", async () => {
    const base = { jobUrl: "https://jobs.ashbyhq.com/ramp/x", descriptionPlain: "About", employmentType: "FullTime", department: "Engineering", publishedAt: "2026-04-07T17:12:35.753+00:00" };
    const { ctx, logs } = fakeContext({
      "https://api.ashbyhq.com/posting-api/job-board/ramp?includeCompensation=true": {
        jobs: [
          { ...base, id: "a", title: " Security Engineer ", location: "New York, NY", secondaryLocations: [{ location: "Remote (US)" }], workplaceType: "Hybrid", isRemote: true, compensation: { scrapeableCompensationSalarySummary: "$211K - $290K" } },
          { ...base, id: "b", title: "Designer", location: "Remote", workplaceType: "Remote" },
          { ...base, id: "c", title: "Office", location: "Miami", workplaceType: "OnSite", isRemote: false },
          { ...base, id: "d", title: "Hidden", isListed: false },
        ],
      },
    });
    const jobs = await ashby.fetchJobs(query, ctx);
    expect(jobs.map((j) => [j.externalId, j.remoteHint])).toEqual([["ramp:a", null], ["ramp:b", true], ["ramp:c", false]]);
    expect(jobs[0]).toMatchObject({ title: "Security Engineer", company: "Ramp", location: "New York, NY; Remote (US)", jobTypes: ["Full-time"], salaryText: "$211K - $290K" });
    expect(logs.join()).toMatch(/Ashby "missing"/);
  });

  it("maps Recruitee offers with requirements and UTC dates", async () => {
    const { ctx } = fakeContext({
      "https://bunq.recruitee.com/api/offers/": {
        offers: [
          { id: 7, title: "Head of Product", careers_url: "https://careers.bunq.com/o/head", company_name: "bunq", location: "Amsterdam, Netherlands", remote: false, hybrid: true, description: "<p>Lead</p>", requirements: "<ul><li>Experience</li></ul>", department: "Product", employment_type_code: "fulltime_permanent", tags: [], published_at: "2026-10-15 09:31:36 UTC", salary: { min: 90000, max: 120000, currency: "EUR", period: "year" } },
        ],
      },
    });
    const [job] = await recruitee.fetchJobs(query, ctx);
    expect(job).toMatchObject({ externalId: "bunq:7", location: "Amsterdam, Netherlands", jobTypes: ["fulltime permanent"], salaryMin: 90000, remoteHint: false, description: "Lead\n\nRequirements\n• Experience" });
    expect(job.postedAt?.toISOString()).toBe("2026-10-15T09:31:36.000Z");
  });

  it("searches SmartRecruiters by title, then fetches each posting once", async () => {
    const base = "https://api.smartrecruiters.com/v1/companies/BoschGroup/postings";
    const { ctx, requests } = fakeContext({
      [`${base}?limit=10&q=Backend%20Developer`]: { content: [{ id: "1" }, { id: "2" }] },
      [`${base}/1`]: {
        id: "1",
        name: "Backend Developer",
        company: { name: "Bosch Group" },
        releasedDate: "2026-10-22T01:23:47.600Z",
        location: { fullLocation: "Changsha, , China", remote: false },
        function: { label: "Engineering" },
        typeOfEmployment: { label: "Full-time" },
        postingUrl: "https://jobs.smartrecruiters.com/BoschGroup/1",
        jobAd: { sections: { jobDescription: { title: "Job Description", text: "<p>Build</p>" }, qualifications: { title: "Qualifications", text: "<p>Python</p>" } } },
      },
    });
    const jobs = await smartrecruiters.fetchJobs(query, ctx);
    expect(jobs).toHaveLength(1); // posting 2 failed and was skipped
    expect(jobs[0]).toMatchObject({ location: "Changsha, China", tags: ["Engineering"], remoteHint: false });
    expect(jobs[0].description).toBe("Job Description\nBuild\n\nQualifications\nPython");
    expect(requests).toHaveLength(3);
  });
});
