// Languages offered in the UI. "auto" lets Claude match the job posting.

export const LETTER_LANGUAGES = [
  { code: "auto", label: "Same as the job posting" },
  { code: "en", label: "English" },
  { code: "fr", label: "French" },
  { code: "de", label: "German" },
  { code: "es", label: "Spanish" },
  { code: "it", label: "Italian" },
  { code: "nl", label: "Dutch" },
  { code: "pt", label: "Portuguese" },
  { code: "pl", label: "Polish" },
  { code: "ar", label: "Arabic" },
] as const;

export type LetterLanguage = (typeof LETTER_LANGUAGES)[number]["code"];

export const TONES = ["formal", "modern"] as const;
export type Tone = (typeof TONES)[number];

const RTL = new Set(["ar", "he", "fa", "ur"]);

export function isRtl(language: string): boolean {
  return RTL.has(language.toLowerCase().slice(0, 2));
}

export function languageName(code: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Today's date as written in a letter in that language. */
export function letterDate(language: string, date = new Date()): string {
  try {
    return new Intl.DateTimeFormat(language, { day: "numeric", month: "long", year: "numeric" }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}
