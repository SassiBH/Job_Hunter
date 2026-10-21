import { callStructured } from "@/lib/claude/client";
import { db } from "@/lib/db";
import { cleanProfile, emptyProfile, ProfileSchema, type Profile } from "@/schemas/profile";
import {
  defaultPreferences,
  PreferencesSchema,
  type Preferences,
} from "@/schemas/preferences";

const PROFILE_ID = 1;

export interface StoredProfile {
  profile: Profile;
  rawResumeText: string | null;
  resumeFileName: string | null;
  updatedAt: string;
}

export async function getProfile(): Promise<StoredProfile | null> {
  const row = await db.profile.findUnique({ where: { id: PROFILE_ID } });
  if (!row) return null;
  // Fill any fields added to the schema after this row was saved.
  const parsed = ProfileSchema.safeParse({ ...emptyProfile(), ...(row.data as object) });
  return {
    profile: parsed.success ? parsed.data : emptyProfile(),
    rawResumeText: row.rawResumeText,
    resumeFileName: row.resumeFileName,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function saveProfile(
  profile: Profile,
  resume?: { rawText: string; fileName: string },
): Promise<StoredProfile> {
  const data = cleanProfile(ProfileSchema.parse(profile));
  const resumeFields = resume
    ? { rawResumeText: resume.rawText, resumeFileName: resume.fileName }
    : {};
  const row = await db.profile.upsert({
    where: { id: PROFILE_ID },
    create: { id: PROFILE_ID, data, ...resumeFields },
    update: { data, ...resumeFields },
  });
  return {
    profile: data,
    rawResumeText: row.rawResumeText,
    resumeFileName: row.resumeFileName,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function extractProfile(resumeText: string, fileKind: string): Promise<Profile> {
  const profile = await callStructured({
    feature: "extract-profile",
    prompt: "extract-profile",
    vars: { resume_text: resumeText, file_kind: fileKind.toUpperCase() },
    schema: ProfileSchema,
    effort: "medium",
  });
  return cleanProfile(profile);
}

export async function getPreferences(): Promise<Preferences> {
  const row = await db.searchPreferences.findUnique({ where: { id: PROFILE_ID } });
  if (!row) return defaultPreferences();
  const parsed = PreferencesSchema.safeParse({ ...defaultPreferences(), ...(row.data as object) });
  return parsed.success ? parsed.data : defaultPreferences();
}

export async function savePreferences(prefs: Preferences): Promise<Preferences> {
  const list = (xs: string[]) => [...new Set(xs.map((x) => x.trim()).filter(Boolean))];
  const data = PreferencesSchema.parse({
    ...prefs,
    targetTitles: list(prefs.targetTitles),
    workLanguages: list(prefs.workLanguages),
    relocationCountries: list(prefs.relocationCountries),
    homeCountry: prefs.homeCountry.trim(),
    homeCity: prefs.homeCity.trim(),
  });
  // Preferences hang off the profile; create an empty profile if needed.
  await db.profile.upsert({
    where: { id: PROFILE_ID },
    create: { id: PROFILE_ID, data: emptyProfile() },
    update: {},
  });
  await db.searchPreferences.upsert({
    where: { id: PROFILE_ID },
    create: { id: PROFILE_ID, profileId: PROFILE_ID, data },
    update: { data },
  });
  return data;
}
