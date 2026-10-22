import { currentUserId } from "@/lib/auth/context";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { callStructured } from "@/lib/claude/client";
import { db } from "@/lib/db";
import { getPreferences, getProfile } from "@/lib/profile";
import { offerVars } from "@/lib/scoring/claude";
import { profileForPrompt } from "@/lib/scoring/profile";
import { emptyProfile, type Profile } from "@/schemas/profile";
import { findUnsupportedNumbers, type LetterWarning } from "./check";
import { isRtl, languageName, letterDate, type LetterLanguage, type Tone } from "./languages";
import { providerModel } from "@/lib/claude/providers";

export const LetterOutputSchema = z.object({
  language: z.string().describe("ISO 639-1 code of the language the letter is written in"),
  subject: z.string(),
  greeting: z.string(),
  paragraphs: z.array(z.string()),
  closing: z.string(),
});

export class LetterNotFoundError extends Error {
  constructor(what = "Cover letter") {
    super(`${what} not found`);
    this.name = "LetterNotFoundError";
  }
}

export class LetterSetupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LetterSetupError";
  }
}

export interface LetterJson {
  id: string;
  offerId: string;
  version: number;
  tone: Tone;
  language: string;
  languageName: string;
  rtl: boolean;
  subject: string;
  body: string;
  warnings: LetterWarning[];
  edited: boolean;
  createdAt: string;
  updatedAt: string;
}

type LetterRow = Prisma.CoverLetterGetPayload<object>;

export function toLetterJson(row: LetterRow): LetterJson {
  return {
    id: row.id,
    offerId: row.offerId,
    version: row.version,
    tone: row.tone as Tone,
    language: row.language,
    languageName: languageName(row.language),
    rtl: isRtl(row.language),
    subject: row.subject,
    body: row.body,
    warnings: row.warnings as unknown as LetterWarning[],
    edited: row.edited,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Assemble the editable body: greeting, paragraphs, closing, signature. */
export function composeBody(out: z.infer<typeof LetterOutputSchema>, name: string): string {
  const paragraphs = out.paragraphs.map((p) => p.trim()).filter(Boolean);
  return [out.greeting.trim(), ...paragraphs, `${out.closing.trim()}\n${name}`.trim()].join("\n\n");
}

/** Texts a letter's facts may come from. */
function factSources(profileText: string, offer: { title: string; description: string; company: string }) {
  return [profileText, offer.title, offer.company, offer.description];
}

async function loadContext(offerId: string) {
  const [offer, stored, prefs] = await Promise.all([
    db.jobOffer.findFirst({ where: { id: offerId, userId: currentUserId() } }),
    getProfile(),
    getPreferences(),
  ]);
  if (!offer) throw new LetterNotFoundError("Job offer");
  if (!stored || (!stored.profile.name && !stored.profile.experience.length)) {
    throw new LetterSetupError("Fill in your profile (at least your name and experience) before writing a cover letter.");
  }
  return { offer, profile: stored.profile, profileText: profileForPrompt(stored.profile, prefs) };
}

export async function generateLetter(offerId: string, tone: Tone, language: LetterLanguage): Promise<LetterJson> {
  const { offer, profile, profileText } = await loadContext(offerId);
  const vars = offerVars({ ...offer, tags: [], jobTypes: [] });
  const out = await callStructured({
    feature: "cover-letter",
    prompt: "cover-letter",
    vars: {
      profile: profileText,
      title: vars.title,
      company: vars.company,
      location: vars.location,
      description: vars.description,
      tone,
      language_instruction:
        language === "auto"
          ? "write in the language the job posting is written in."
          : `write in ${languageName(language)}, whatever the posting's language.`,
    },
    schema: LetterOutputSchema,
    effort: "medium",
    maxTokens: 16000,
    cacheSystem: true,
  });

  const lang = (language === "auto" ? out.language : language).toLowerCase().slice(0, 2) || "en";
  const body = composeBody(out, profile.name);
  const subject = out.subject.trim();
  const warnings = findUnsupportedNumbers(`${subject}\n${body}`, factSources(profileText, offer));

  // Next version number for this offer.
  const last = await db.coverLetter.findFirst({ where: { offerId }, orderBy: { version: "desc" }, select: { version: true } });
  const row = await db.coverLetter.create({
    data: {
      offerId,
      version: (last?.version ?? 0) + 1,
      tone,
      language: lang,
      subject,
      body,
      warnings: warnings as unknown as Prisma.InputJsonValue,
      model: providerModel(),
    },
  });
  return toLetterJson(row);
}

export async function updateLetter(id: string, subject: string, body: string): Promise<LetterJson> {
  const existing = await db.coverLetter.findFirst({ where: { id, offer: { userId: currentUserId() } } });
  if (!existing) throw new LetterNotFoundError();
  const { offer, profileText } = await loadContext(existing.offerId);
  // Re-check, so numbers you type yourself are flagged too.
  const warnings = findUnsupportedNumbers(`${subject}\n${body}`, factSources(profileText, offer));
  const row = await db.coverLetter.update({
    where: { id },
    data: { subject, body, warnings: warnings as unknown as Prisma.InputJsonValue, edited: true },
  });
  return toLetterJson(row);
}

export async function listLetters(offerId: string): Promise<LetterJson[]> {
  const rows = await db.coverLetter.findMany({ where: { offerId, offer: { userId: currentUserId() } }, orderBy: { version: "desc" } });
  return rows.map(toLetterJson);
}

export interface LetterHeader {
  senderName: string;
  senderLines: string[];
  date: string;
  recipientLines: string[];
}

export function buildHeader(profile: Profile, offer: { company: string; location: string }, language: string): LetterHeader {
  const c = profile.contact;
  return {
    senderName: profile.name,
    senderLines: [c.location, c.email, c.phone, c.linkedin].map((s) => s.trim()).filter(Boolean),
    date: letterDate(language),
    recipientLines: [offer.company, offer.location].filter(Boolean),
  };
}

/** Everything needed to render or export one letter. */
export async function getLetterForExport(id: string) {
  const row = await db.coverLetter.findFirst({ where: { id, offer: { userId: currentUserId() } }, include: { offer: true } });
  if (!row) throw new LetterNotFoundError();
  const stored = await getProfile();
  const letter = toLetterJson(row);
  return {
    letter,
    header: buildHeader(stored?.profile ?? emptyProfile(), row.offer, letter.language),
    offer: { id: row.offer.id, title: row.offer.title, company: row.offer.company },
  };
}

/** Body split into paragraphs; single newlines stay as line breaks. */
export function bodyParagraphs(body: string): string[] {
  return body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}
