import { currentUserId } from "@/lib/auth/context";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { callStructured } from "@/lib/claude/client";
import { db } from "@/lib/db";
import { languageName, isRtl, type LetterLanguage } from "@/lib/letters/languages";
import { getPreferences, getProfile } from "@/lib/profile";
import { offerVars, profileHash } from "@/lib/scoring/profile";
import { ProfileSchema, type Profile } from "@/schemas/profile";
import { normalizeContent, profileWithIds } from "./ids";
import { resolveResume, type ResolvedResume } from "./resolve";
import { TailoredContentSchema, type HonestyFlag, type TailoredContent } from "./schema";
import { flagId, makeFlag, mergeFlags, REVIEW_FAILED_PATH, textAtPath, validateRules } from "./validate";
import { providerModel } from "@/lib/claude/providers";

export class ResumeNotFoundError extends Error {
  constructor(what = "Tailored resume") {
    super(`${what} not found`);
    this.name = "ResumeNotFoundError";
  }
}

export class ResumeSetupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ResumeSetupError";
  }
}

export class UnresolvedFlagsError extends Error {
  constructor(count: number) {
    super(`Resolve the ${count} honesty flag${count === 1 ? "" : "s"} (fix the text or dismiss the flag) before exporting.`);
    this.name = "UnresolvedFlagsError";
  }
}

export interface ResumeJson {
  id: string;
  offerId: string;
  version: number;
  language: string;
  languageName: string;
  rtl: boolean;
  content: TailoredContent;
  flags: HonestyFlag[];
  unresolved: number;
  /** The profile at tailoring time; the "original" side of the diff. */
  sourceProfile: Profile;
  /** Your profile changed since this version was tailored. */
  profileChanged: boolean;
  edited: boolean;
  createdAt: string;
  updatedAt: string;
}

type Row = Prisma.TailoredResumeGetPayload<object>;

function toJson(row: Row, currentHash: string | null): ResumeJson {
  const flags = row.flags as unknown as HonestyFlag[];
  return {
    id: row.id,
    offerId: row.offerId,
    version: row.version,
    language: row.language,
    languageName: languageName(row.language),
    rtl: isRtl(row.language),
    content: row.content as unknown as TailoredContent,
    flags,
    unresolved: flags.filter((f) => !f.dismissed).length,
    sourceProfile: ProfileSchema.parse(row.sourceProfile),
    profileChanged: currentHash !== null && currentHash !== row.profileHash,
    edited: row.edited,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function currentProfile() {
  const [stored, prefs] = await Promise.all([getProfile(), getPreferences()]);
  return { profile: stored?.profile ?? null, prefs, hash: stored ? profileHash(stored.profile, prefs) : null };
}

// --- Claude review -------------------------------------------------------------

const ReviewSchema = z.object({
  issues: z.array(z.object({ path: z.string(), quote: z.string(), problem: z.string() })),
});

/** The tailored resume as labeled text for the reviewer, with paths matching flag paths. */
export function labeledTailored(content: TailoredContent, profile: Profile): string {
  const lines = [`[headline] ${content.headline}`, `[summary] ${content.summary}`, `[skills] ${content.skills.join(", ")}`];
  content.experience.forEach((e, i) => {
    if (!e.include) return;
    const role = profile.experience[i];
    lines.push(`Role ${e.id}: ${role?.role} at ${role?.company}`);
    e.bullets.forEach((b, j) => lines.push(`  [experience.${e.id}.${j}] ${b.text}  (based on: ${b.sourceIds.join(", ") || "none"})`));
  });
  for (const p of content.projects) if (p.include) lines.push(`[projects.${p.id}] ${p.description}`);
  return lines.join("\n");
}

async function reviewWithClaude(content: TailoredContent, profile: Profile): Promise<HonestyFlag[]> {
  const { issues } = await callStructured({
    feature: "validate-honesty",
    prompt: "validate-honesty",
    vars: { profile_json: JSON.stringify(profileWithIds(profile), null, 1), tailored: labeledTailored(content, profile) },
    schema: ReviewSchema,
    effort: "medium",
    maxTokens: 16000,
  });
  const squash = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  return issues
    .filter((i) => i.quote.trim() && squash(textAtPath(content, i.path)).includes(squash(i.quote)))
    .map((i) => ({ ...makeFlag(i.path, "claim", i.quote.trim(), i.problem.trim(), "claude"), id: flagId(i.path, "claim", i.quote) }));
}

// --- generate / edit -------------------------------------------------------------

export async function generateResume(offerId: string, language: LetterLanguage): Promise<ResumeJson> {
  const [offer, { profile, prefs, hash }] = await Promise.all([
    db.jobOffer.findFirst({ where: { id: offerId, userId: currentUserId() } }),
    currentProfile(),
  ]);
  if (!offer) throw new ResumeNotFoundError("Job offer");
  if (!profile || !hash || profile.experience.length === 0) {
    throw new ResumeSetupError("Add your work experience on the Profile page before tailoring a resume.");
  }

  const vars = offerVars({ ...offer, tags: [], jobTypes: [] });
  const raw = await callStructured({
    feature: "tailor-resume",
    prompt: "tailor-resume",
    vars: {
      profile_json: JSON.stringify(profileWithIds(profile), null, 1),
      target_titles: prefs.targetTitles.join(", ") || "(none)",
      title: vars.title,
      company: vars.company,
      location: vars.location,
      description: vars.description,
      language_instruction:
        language === "auto"
          ? "the language the job posting is written in."
          : `${languageName(language)}, whatever the posting's language.`,
    },
    schema: TailoredContentSchema,
    effort: "medium",
    // Larger non-streaming requests are refused by the SDK; a resume fits well within this.
    maxTokens: 16000,
    cacheSystem: true,
  });
  const content = normalizeContent(language === "auto" ? raw : { ...raw, language }, profile);

  const ruleFlags = validateRules({ profile, prefs, content, posting: offer.description });
  // The semantic review is a second, optional AI call (Settings → AI); the free
  // rule checks always run. If the review fails, the rule flags still stand.
  let claudeFlags: HonestyFlag[] = [];
  let reviewNote: HonestyFlag[] = [];
  const settings = await db.userSettings.findUnique({ where: { userId: currentUserId() }, select: { aiHonestyReview: true } });
  if (settings?.aiHonestyReview) {
    try {
      claudeFlags = await reviewWithClaude(content, profile);
    } catch (error) {
      reviewNote = [makeFlag(REVIEW_FAILED_PATH, "claim", "review", `The automatic honesty review failed (${(error as Error).message}). Check the resume against your profile yourself.`)];
    }
  }

  const last = await db.tailoredResume.findFirst({ where: { offerId }, orderBy: { version: "desc" }, select: { version: true } });
  const row = await db.tailoredResume.create({
    data: {
      offerId,
      version: (last?.version ?? 0) + 1,
      language: content.language,
      content: content as unknown as Prisma.InputJsonValue,
      flags: [...ruleFlags, ...claudeFlags, ...reviewNote] as unknown as Prisma.InputJsonValue,
      sourceProfile: profile as unknown as Prisma.InputJsonValue,
      profileHash: hash,
      model: providerModel(),
    },
  });
  return toJson(row, hash);
}

async function loadRow(id: string) {
  const row = await db.tailoredResume.findFirst({ where: { id, offer: { userId: currentUserId() } }, include: { offer: true } });
  if (!row) throw new ResumeNotFoundError();
  return row;
}

/** Save edits: normalize against the snapshot, re-run the rules, keep dismissals. */
export async function updateResume(id: string, edited: TailoredContent): Promise<ResumeJson> {
  const row = await loadRow(id);
  const source = ProfileSchema.parse(row.sourceProfile);
  const { prefs, hash } = await currentProfile();
  const content = normalizeContent({ ...edited, language: row.language }, source);
  const fresh = validateRules({ profile: source, prefs, content, posting: row.offer.description });
  const flags = mergeFlags(fresh, row.flags as unknown as HonestyFlag[], content);
  const updated = await db.tailoredResume.update({
    where: { id },
    data: {
      content: content as unknown as Prisma.InputJsonValue,
      flags: flags as unknown as Prisma.InputJsonValue,
      edited: true,
    },
  });
  return toJson(updated, hash);
}

export async function setFlagDismissed(id: string, flag: string, dismissed: boolean): Promise<ResumeJson> {
  const row = await loadRow(id);
  const flags = (row.flags as unknown as HonestyFlag[]).map((f) => (f.id === flag ? { ...f, dismissed } : f));
  const updated = await db.tailoredResume.update({ where: { id }, data: { flags: flags as unknown as Prisma.InputJsonValue } });
  return toJson(updated, (await currentProfile()).hash);
}

export async function listResumes(offerId: string): Promise<ResumeJson[]> {
  const [rows, { hash }] = await Promise.all([
    db.tailoredResume.findMany({ where: { offerId, offer: { userId: currentUserId() } }, orderBy: { version: "desc" } }),
    currentProfile(),
  ]);
  return rows.map((r) => toJson(r, hash));
}

export async function getResumeForExport(id: string, requireResolved = true): Promise<{
  resume: ResumeJson;
  resolved: ResolvedResume;
  offer: { id: string; title: string; company: string };
}> {
  const row = await loadRow(id);
  const resume = toJson(row, (await currentProfile()).hash);
  if (requireResolved && resume.unresolved > 0) throw new UnresolvedFlagsError(resume.unresolved);
  return {
    resume,
    resolved: resolveResume(resume.sourceProfile, resume.content),
    offer: { id: row.offer.id, title: row.offer.title, company: row.offer.company },
  };
}
