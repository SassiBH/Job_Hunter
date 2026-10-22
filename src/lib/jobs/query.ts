import { currentUserId } from "@/lib/auth/context";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { contentHash } from "@/lib/classify";
import { countryName } from "@/lib/classify/geo";
import { getPreferences, getProfile } from "@/lib/profile";
import { profileHash } from "@/lib/scoring/profile";
import type { Arrangement, Evidence, RemoteScopeKind, TriState, WorkMode } from "@/lib/classify/types";
import type { SourceRef } from "@/lib/search/store";

const WORK_MODES = ["local", "remote", "relocation", "unknown"] as const;
const TRI = ["yes", "no", "unknown"] as const;

export const JobListParams = z.object({
  q: z.string().trim().max(200).default(""),
  source: z.string().trim().default(""),
  workMode: z.enum(WORK_MODES).optional().catch(undefined),
  visa: z.enum(TRI).optional().catch(undefined),
  country: z.string().trim().toUpperCase().max(2).default(""),
  /** Hide remote offers whose location restriction excludes your home country. */
  hideIneligible: z
    .enum(["0", "1"])
    .default("0")
    .transform((v) => v === "1"),
  sort: z.enum(["match", "newest"]).default("match").catch("match"),
  /** Only offers Claude scored at least this high; 0 = no filter. */
  minScore: z.coerce.number().int().min(0).max(100).default(0).catch(0),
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
  workMode: WorkMode | null;
  arrangement: Arrangement | null;
  country: string | null;
  countryName: string | null;
  remoteScope: RemoteScopeKind | null;
  remoteRegions: string | null;
  remoteEligible: TriState | null;
  visaSponsorship: TriState | null;
  /** Free keyword relevance, 0-100 relative to the best offer. */
  prefilterScore: number | null;
  match: JobMatch | null;
}

export interface JobMatch {
  score: number;
  matchedSkills: string[];
  missingSkills: string[];
  explanation: string;
  scoredAt: string;
  /** The profile or the listing changed since this score was computed. */
  outdated: boolean;
}

export interface JobDetail extends JobSummary {
  description: string;
  evidence: Evidence[];
  classifiedAt: string | null;
}

export interface Facet {
  value: string;
  label: string;
  count: number;
}

export interface JobListResult {
  items: JobSummary[];
  total: number;
  page: number;
  pageSize: number;
  facets: { sources: { source: string; count: number }[]; workMode: Facet[]; visa: Facet[]; country: Facet[] };
}

type Row = Prisma.JobOfferGetPayload<{ include: { match: true } }>;

/** Hash of the current profile, to flag scores computed from an older one. */
async function currentProfileHash(): Promise<string | null> {
  const stored = await getProfile();
  return stored ? profileHash(stored.profile, await getPreferences()) : null;
}

function toMatch(row: Row, profileHashNow: string | null): JobMatch | null {
  const m = row.match;
  if (!m) return null;
  return {
    score: m.score,
    matchedSkills: m.matchedSkills as string[],
    missingSkills: m.missingSkills as string[],
    explanation: m.explanation,
    scoredAt: m.createdAt.toISOString(),
    outdated: m.profileHash !== profileHashNow || m.offerHash !== contentHash(row),
  };
}

function toSummary(row: Row, profileHashNow: string | null): JobSummary {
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
    workMode: row.workMode as WorkMode | null,
    arrangement: row.arrangement as Arrangement | null,
    country: row.country,
    countryName: countryName(row.country),
    remoteScope: row.remoteScope as RemoteScopeKind | null,
    remoteRegions: row.remoteRegions,
    remoteEligible: row.remoteEligible as TriState | null,
    visaSponsorship: row.visaSponsorship as TriState | null,
    prefilterScore: row.prefilterScore,
    match: toMatch(row, profileHashNow),
  };
}

const LABELS: Record<string, string> = {
  local: "Local",
  remote: "Remote",
  relocation: "Relocation",
  unknown: "Unknown",
  yes: "Sponsors visa",
  no: "No sponsorship",
};

function facet<T extends string>(rows: { key: T | null; count: number }[], label: (v: T) => string): Facet[] {
  return rows
    .filter((r): r is { key: T; count: number } => r.key !== null)
    .map((r) => ({ value: r.key, label: label(r.key), count: r.count }))
    .sort((a, b) => b.count - a.count);
}

export async function listJobs(params: JobListParams): Promise<JobListResult> {
  const userId = currentUserId();
  const where: Prisma.JobOfferWhereInput = { userId };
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
  if (params.workMode) where.workMode = params.workMode;
  if (params.visa) where.visaSponsorship = params.visa;
  if (params.country) where.country = params.country;
  if (params.hideIneligible) where.NOT = { workMode: "remote", remoteEligible: "no" };
  if (params.minScore > 0) where.matchScore = { gte: params.minScore };

  const newest: Prisma.JobOfferOrderByWithRelationInput[] = [
    { postedAt: { sort: "desc", nulls: "last" } },
    { firstSeenAt: "desc" },
  ];
  // Best match: Claude score, then the free keyword score for unscored offers.
  const orderBy: Prisma.JobOfferOrderByWithRelationInput[] =
    params.sort === "match"
      ? [
          { matchScore: { sort: "desc", nulls: "last" } },
          { prefilterScore: { sort: "desc", nulls: "last" } },
          ...newest,
        ]
      : newest;

  const [rows, total, sources, modes, visas, countries, hashNow] = await Promise.all([
    db.jobOffer.findMany({
      where,
      orderBy,
      include: { match: true },
      skip: (params.page - 1) * params.pageSize,
      take: params.pageSize,
    }),
    db.jobOffer.count({ where }),
    db.jobOffer.groupBy({ by: ["source"], where: { userId }, _count: { _all: true } }),
    db.jobOffer.groupBy({ by: ["workMode"], where: { userId }, _count: { _all: true } }),
    db.jobOffer.groupBy({ by: ["visaSponsorship"], where: { userId }, _count: { _all: true } }),
    db.jobOffer.groupBy({ by: ["country"], where: { userId }, _count: { _all: true } }),
    currentProfileHash(),
  ]);

  return {
    items: rows.map((row) => toSummary(row, hashNow)),
    total,
    page: params.page,
    pageSize: params.pageSize,
    facets: {
      sources: sources.map((f) => ({ source: f.source, count: f._count._all })),
      workMode: facet(modes.map((f) => ({ key: f.workMode, count: f._count._all })), (v) => LABELS[v] ?? v),
      visa: facet(visas.map((f) => ({ key: f.visaSponsorship, count: f._count._all })), (v) =>
        v === "unknown" ? "Visa not mentioned / unclear" : (LABELS[v] ?? v),
      ),
      country: facet(countries.map((f) => ({ key: f.country, count: f._count._all })), (v) => countryName(v) ?? v),
    },
  };
}

export async function getJob(id: string): Promise<JobDetail | null> {
  const [row, hashNow] = await Promise.all([
    db.jobOffer.findFirst({ where: { id, userId: currentUserId() }, include: { match: true } }),
    currentProfileHash(),
  ]);
  return row
    ? {
        ...toSummary(row, hashNow),
        description: row.description,
        evidence: (row.evidence as unknown as Evidence[] | null) ?? [],
        classifiedAt: row.classifiedAt?.toISOString() ?? null,
      }
    : null;
}
