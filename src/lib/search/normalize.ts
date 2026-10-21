// Normalization used for deduplication and keyword matching.

export function stripDiacritics(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

function basic(s: string): string {
  return stripDiacritics(s.toLowerCase())
    .replace(/[^a-z0-9+#]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

// "(m/w/d)", "(f/m/x)", "(all genders)", "(h/f)", "(remote)", "- Remote", "100% remote"...
const TITLE_NOISE = [
  /\((?:[mwfdxhn*]\s*\/\s*)+[mwfdxhn*]\)/gi,
  /\b(?:[mwfdxhn]\s*\/\s*){2,}[mwfdxhn]\b/gi,
  /\((?:all genders?|gn|any gender)\)/gi,
  /[(\[]\s*(?:100\s*%\s*)?remote[^)\]]*[)\]]/gi,
  /\s[-–|]\s*(?:100\s*%\s*)?(?:fully\s+)?remote\b.*$/gi,
];

export function normalizeTitle(title: string): string {
  let t = title;
  for (const re of TITLE_NOISE) t = t.replace(re, " ");
  // Same tokenization as matching, so "Front-end Developer" == "Frontend Developer".
  return keywordTokens(t).join(" ");
}

const COMPANY_SUFFIXES = new Set([
  "gmbh", "ag", "kg", "se", "inc", "llc", "ltd", "limited", "plc", "corp", "corporation",
  "co", "sa", "sas", "sarl", "srl", "spa", "bv", "nv", "ab", "oy", "as", "aps", "pty", "pvt",
]);

export function normalizeCompany(company: string): string {
  // Drop dots first so "S.A." and "Inc." become suffix words.
  const words = basic(company.replace(/&/g, " ").replace(/\./g, "")).split(" ");
  while (words.length > 1 && COMPANY_SUFFIXES.has(words[words.length - 1])) words.pop();
  return words.join(" ");
}

const REMOTE_LOCATION = /^(remote|worldwide|anywhere|global|work from home|wfh)\b/;

/** Only the first location segment: "Berlin, Germany" and "Berlin" match. */
export function normalizeLocation(location: string): string {
  const first = basic(location.split(/[,;/|]/)[0] ?? "");
  if (!first || REMOTE_LOCATION.test(first)) return "remote";
  return first;
}

export function dedupKey(job: {
  title: string;
  company: string;
  location: string;
  remoteHint?: boolean | null;
}): string {
  // Remote listings describe eligibility very differently per source
  // ("Remote" vs "Europe, USA, APAC"), so they all share one location.
  const location = job.remoteHint === true ? "remote" : normalizeLocation(job.location);
  return [normalizeTitle(job.title), normalizeCompany(job.company), location].join("|");
}

// --- keyword matching ---------------------------------------------------------

const PHRASES: [RegExp, string][] = [
  [/\bfront[\s-]?end\b/g, "frontend"],
  [/\bback[\s-]?end\b/g, "backend"],
  [/\bfull[\s-]?stack\b/g, "fullstack"],
  [/\bnode[\s.]?js\b/g, "nodejs"],
  [/\breact[\s.]?js\b/g, "react"],
  [/\bvue[\s.]?js\b/g, "vue"],
  [/\bnext[\s.]?js\b/g, "nextjs"],
  [/\bdev[\s-]?ops\b/g, "devops"],
  [/\bmachine learning\b/g, "ml"],
  [/\bc\s*#/g, "csharp"],
  [/\bc\s*\+\+/g, "cpp"],
];

// Words that name the same kind of role across languages.
const TOKEN_ALIASES: Record<string, string> = {
  developer: "dev",
  engineer: "dev",
  programmer: "dev",
  entwickler: "dev",
  developpeur: "dev",
  developpeuse: "dev",
  ingenieur: "dev",
  softwareentwickler: "dev",
  javascript: "js",
  typescript: "ts",
  golang: "go",
  postgresql: "postgres",
};

const STOPWORDS = new Set(["and", "or", "the", "of", "for", "with", "in", "a", "an", "de", "et", "und", "der", "die", "das", "en", "to"]);

/** Seniority words are ignored when comparing a job title to a target title. */
export const SENIORITY_WORDS = new Set([
  "senior", "sr", "junior", "jr", "lead", "principal", "staff", "mid", "intermediate",
  "intern", "internship", "trainee", "head", "chief", "werkstudent", "praktikant", "i", "ii", "iii",
]);

export function keywordTokens(text: string): string[] {
  let t = stripDiacritics(text.toLowerCase());
  for (const [re, replacement] of PHRASES) t = t.replace(re, replacement);
  return t
    .replace(/[^a-z0-9+#]+/g, " ")
    .split(" ")
    .filter((w) => w && !STOPWORDS.has(w))
    .map((w) => TOKEN_ALIASES[w] ?? w);
}
