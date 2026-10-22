import { currentUserId } from "@/lib/auth/context";
import type { Prisma } from "@/generated/prisma/client";
import { countryName } from "@/lib/classify/geo";
import { db } from "@/lib/db";
import { addHistory, appliedAt, STATUSES, type HistoryEntry, type Status } from "./status";

export class ApplicationNotFoundError extends Error {
  constructor(what = "Application") {
    super(`${what} not found`);
    this.name = "ApplicationNotFoundError";
  }
}

export class InvalidAttachmentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidAttachmentError";
  }
}

const include = {
  offer: {
    select: {
      id: true, title: true, company: true, location: true, url: true, source: true,
      workMode: true, country: true, visaSponsorship: true, prefilterScore: true, postedAt: true,
    },
  },
  coverLetter: { select: { id: true, version: true, language: true, updatedAt: true } },
  resume: { select: { id: true, version: true, language: true, updatedAt: true, flags: true } },
} satisfies Prisma.ApplicationInclude;

type Row = Prisma.ApplicationGetPayload<{ include: typeof include }>;

export interface ApplicationJson {
  id: string;
  status: Status;
  notes: string;
  history: HistoryEntry[];
  appliedAt: string | null;
  createdAt: string;
  updatedAt: string;
  offer: Row["offer"] & { countryName: string | null; postedAt: string | null };
  coverLetter: { id: string; version: number; language: string } | null;
  resume: { id: string; version: number; language: string; unresolvedFlags: number } | null;
}

function toJson(row: Row): ApplicationJson {
  return {
    id: row.id,
    status: row.status as Status,
    notes: row.notes,
    history: row.history as unknown as HistoryEntry[],
    appliedAt: row.appliedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    offer: { ...row.offer, countryName: countryName(row.offer.country), postedAt: row.offer.postedAt?.toISOString() ?? null } as ApplicationJson["offer"],
    coverLetter: row.coverLetter ? { id: row.coverLetter.id, version: row.coverLetter.version, language: row.coverLetter.language } : null,
    resume: row.resume
      ? {
          id: row.resume.id,
          version: row.resume.version,
          language: row.resume.language,
          unresolvedFlags: (row.resume.flags as unknown as { dismissed: boolean }[]).filter((f) => !f.dismissed).length,
        }
      : null,
  };
}

export async function listApplications(): Promise<ApplicationJson[]> {
  const rows = await db.application.findMany({ where: { offer: { userId: currentUserId() } }, include, orderBy: { updatedAt: "desc" } });
  return rows.map(toJson);
}

export async function getApplicationForOffer(offerId: string): Promise<ApplicationJson | null> {
  const row = await db.application.findFirst({ where: { offerId, offer: { userId: currentUserId() } }, include });
  return row ? toJson(row) : null;
}

/** Start tracking an offer (idempotent: returns the existing application). */
export async function saveOffer(offerId: string): Promise<ApplicationJson> {
  const offer = await db.jobOffer.findFirst({ where: { id: offerId, userId: currentUserId() }, select: { id: true } });
  if (!offer) throw new ApplicationNotFoundError("Job offer");
  const row = await db.application.upsert({
    where: { offerId },
    create: { offerId, status: "saved", history: addHistory([], "saved") as unknown as Prisma.InputJsonValue },
    update: {},
    include,
  });
  return toJson(row);
}

export interface ApplicationUpdate {
  status?: Status;
  notes?: string;
  /** null detaches; undefined leaves unchanged. */
  coverLetterId?: string | null;
  resumeId?: string | null;
}

/** Latest version ids for an offer, used when you mark it applied. */
async function latestDocuments(offerId: string) {
  const [letter, resume] = await Promise.all([
    db.coverLetter.findFirst({ where: { offerId }, orderBy: { version: "desc" }, select: { id: true } }),
    db.tailoredResume.findFirst({ where: { offerId }, orderBy: { version: "desc" }, select: { id: true } }),
  ]);
  return { coverLetterId: letter?.id ?? null, resumeId: resume?.id ?? null };
}

export async function updateApplication(id: string, update: ApplicationUpdate): Promise<ApplicationJson> {
  const existing = await db.application.findFirst({ where: { id, offer: { userId: currentUserId() } } });
  if (!existing) throw new ApplicationNotFoundError();

  // Attached documents must belong to this offer.
  if (update.coverLetterId) {
    const letter = await db.coverLetter.findUnique({ where: { id: update.coverLetterId }, select: { offerId: true } });
    if (letter?.offerId !== existing.offerId) throw new InvalidAttachmentError("That cover letter belongs to another offer.");
  }
  if (update.resumeId) {
    const resume = await db.tailoredResume.findUnique({ where: { id: update.resumeId }, select: { offerId: true } });
    if (resume?.offerId !== existing.offerId) throw new InvalidAttachmentError("That resume belongs to another offer.");
  }

  const data: Prisma.ApplicationUncheckedUpdateInput = {};
  if (update.notes !== undefined) data.notes = update.notes;
  if (update.coverLetterId !== undefined) data.coverLetterId = update.coverLetterId;
  if (update.resumeId !== undefined) data.resumeId = update.resumeId;

  if (update.status && update.status !== existing.status) {
    const history = addHistory(existing.history as unknown as HistoryEntry[], update.status);
    data.status = update.status;
    data.history = history as unknown as Prisma.InputJsonValue;
    data.appliedAt = appliedAt(history);
    // Applying: keep exactly what you sent, unless you already chose.
    if (update.status === "applied") {
      const latest = await latestDocuments(existing.offerId);
      if (!existing.coverLetterId && update.coverLetterId === undefined) data.coverLetterId = latest.coverLetterId;
      if (!existing.resumeId && update.resumeId === undefined) data.resumeId = latest.resumeId;
    }
  }

  const row = await db.application.update({ where: { id }, data, include });
  return toJson(row);
}

/** Stop tracking (the offer, letters and resumes are kept). */
export async function removeApplication(id: string): Promise<void> {
  const deleted = await db.application.deleteMany({ where: { id, offer: { userId: currentUserId() } } });
  if (deleted.count === 0) throw new ApplicationNotFoundError();
}

export async function statusCounts(): Promise<Record<Status, number>> {
  const groups = await db.application.groupBy({ by: ["status"], where: { offer: { userId: currentUserId() } }, _count: { _all: true } });
  const counts = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<Status, number>;
  for (const g of groups) if (g.status in counts) counts[g.status as Status] = g._count._all;
  return counts;
}
