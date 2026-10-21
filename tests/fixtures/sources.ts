// Synthetic payloads in the shape each API returned on 2026-10-21.

export const remotiveFeed = {
  "0-legal-notice": "Legal warning - please link back to Remotive…",
  "job-count": 3,
  jobs: [
    {
      id: 101,
      url: "https://remotive.com/remote-jobs/software-development/frontend-developer-101",
      title: "Senior Frontend Developer",
      company_name: "Acme Remote",
      company_logo: "https://remotive.com/job/101/logo",
      category: "Software Development",
      tags: ["react", "Typescript ", "react"],
      job_type: "full_time",
      publication_date: "2026-10-17T16:04:29",
      candidate_required_location: "Europe, UTC-1 to UTC+3",
      salary: "$90k - $110k",
      description: "<p>We build <strong>things</strong> &amp; more.</p><ul><li>React</li><li>TypeScript</li></ul>",
    },
    {
      id: 102,
      url: "https://remotive.com/remote-jobs/data/data-analyst-102",
      title: "Data Analyst",
      company_name: "Numbers Inc",
      tags: [],
      job_type: "contract",
      publication_date: "2026-10-16T10:00:00",
      candidate_required_location: "",
      salary: "",
      description: "<p>SQL all day</p>",
    },
    { id: 103, title: "Broken listing without company or url" },
  ],
};

export const remoteOkFeed = [
  { last_updated: 1792592961, legal: "API Terms of Service: Please link back…" },
  {
    slug: "remote-react-native-dev-somnio-1",
    id: "1",
    epoch: 1792022419,
    date: "2026-10-15T00:00:19+00:00",
    company: "Somnio Software",
    company_logo: "",
    position: "Sr React Native Developer",
    tags: ["react native", "react", "javascript"],
    description: "<p><strong>QuÃ© es Deazy</strong><br />Desarrollo â€“ remoto</p>",
    location: "New York, New York, United States",
    salary_min: 0,
    salary_max: 0,
    url: "https://remoteOK.com/remote-jobs/remote-react-native-dev-somnio-1",
  },
  {
    slug: "remote-backend-engineer-2",
    id: "2",
    epoch: 1791900000,
    date: "2026-10-13T10:00:00+00:00",
    company: "Backendly",
    position: "Backend Engineer",
    tags: ["go", "postgres"],
    description: "<p>Go &amp; Postgres</p>",
    location: "Ciudad de MÃ©xico, Mexico",
    salary_min: 120000,
    salary_max: 150000,
    url: "https://remoteOK.com/remote-jobs/remote-backend-engineer-2",
  },
];

const arbeitnowJob = (slug: string, extra: Record<string, unknown> = {}) => ({
  slug,
  company_name: "Beispiel GmbH",
  title: "Frontend Entwickler (m/w/d)",
  description: "<p>Wir suchen…</p>",
  remote: false,
  url: `https://www.arbeitnow.com/jobs/companies/beispiel/${slug}`,
  tags: ["IT"],
  job_types: ["Full-time permanent"],
  location: "Berlin",
  created_at: 1792610411,
  ...extra,
});

const page = (data: unknown[], next: string | null) => ({ data, links: { next }, meta: { per_page: 300 } });

const BASE = "https://www.arbeitnow.com/api/job-board-api";

export const arbeitnowResponses: Record<string, unknown> = {
  [`${BASE}?page=1&visa_sponsorship=true`]: page(
    [arbeitnowJob("visa-job-1"), arbeitnowJob("shared-job", { title: "Shared Job" })],
    `${BASE}?page=2&visa_sponsorship=true`,
  ),
  [`${BASE}?page=2&visa_sponsorship=true`]: page([arbeitnowJob("visa-job-2")], null),
  [`${BASE}?page=1`]: page(
    [
      arbeitnowJob("shared-job", { title: "Shared Job" }),
      arbeitnowJob("plain-job", { remote: true, location: "" }),
      { slug: "broken" },
    ],
    null,
  ),
};
