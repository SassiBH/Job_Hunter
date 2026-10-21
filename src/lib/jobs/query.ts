import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import type { SourceRef } from "@/lib/search/store";

export const JobListParams = z.object({
  q: z.string().trim().max(200).default(""),
  source: z.string().trim().default(""),
  /** Only offers posted within this many days; 0 = any time. */
  postedWithinDays: z.coerce.number().int().min(0).max(365).default(0),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

export type JobListParams = z.infer<typeof JobListParams>;

export interface JobSummary {
  id: string;
  title: string;
  company: string;
  location: string;
  source: string;
  sources: SourceRef[];
  url: string;
  postedAt: string | null;
  firstSeenAt: string;
  tags: string[];
  jobTypes: string[];
  salaryText: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  remoteHint: boolean | null;
  visaHint: boolean | null;
  snippet: string;
}

export interface JobDetail extends JobSummary {
  description: string;
}

export interface JobListResult {
  items: JobSummary[];
  total: number;
  page: number;
  pageSize: number;
  facets: { sources: { source: string; count: number }[] };
}

type Row = Prisma.JobOfferGetPayload<object>;

function toSummary(row: Row): JobSummary {
  const snippet = row.description.replace(/\s+/g, " ").slice(0, 240);
  return {
    id: row.id,
    title: row.title,
    company: row.company,
    location: row.location,
    source: row.source,
    sources: row.sources as unknown as SourceRef[],
    url: row.url,
    postedAt: row.postedAt?.toISOString() ?? null,
    firstSeenAt: row.firstSeenAt.toISOString(),
    tags: row.tags as string[],
    jobTypes: row.jobTypes as string[],
    salaryText: row.salaryText,
    salaryMin: row.salaryMin,
    salaryMax: row.salaryMax,
    salaryCurrency: row.salaryCurrency,
    remoteHint: row.remoteHint,
    visaHint: row.visaHint,
    snippet: snippet.length === 240 ? `${snippet}…` : snippet,
  };
}

export async function listJobs(params: JobListParams): Promise<JobListResult> {
  const where: Prisma.JobOfferWhereInput = {};
  if (params.q) {
    // SQLite LIKE is case-insensitive for ASCII. On Postgres add `mode: "insensitive"`.
    where.OR = [
      { title: { contains: params.q } },
      { company: { contains: params.q } },
      { location: { contains: params.q } },
    ];
  }
  if (params.source) where.source = params.source;
  if (params.postedWithinDays > 0) {
    where.postedAt = { gte: new Date(Date.now() - params.postedWithinDays * 86_400_000) };
  }

  const [rows, total, facets] = await Promise.all([
    db.jobOffer.findMany({
      where,
      orderBy: [{ postedAt: { sort: "desc", nulls: "last" } }, { firstSeenAt: "desc" }],
      skip: (params.page - 1) * params.pageSize,
      take: params.pageSize,
    }),
    db.jobOffer.count({ where }),
    db.jobOffer.groupBy({ by: ["source"], _count: { _all: true } }),
  ]);

  return {
    items: rows.map(toSummary),
    total,
    page: params.page,
    pageSize: params.pageSize,
    facets: {
      sources: facets.map((f) => ({ source: f.source, count: f._count._all })),
    },
  };
}

export async function getJob(id: string): Promise<JobDetail | null> {
  const row = await db.jobOffer.findUnique({ where: { id } });
  return row ? { ...toSummary(row), description: row.description } : null;
}
