import { createHash } from "node:crypto";
import { keywordTokens, SENIORITY_WORDS } from "@/lib/search/normalize";
import type { Preferences } from "@/schemas/preferences";
import type { Profile } from "@/schemas/profile";
import { bulletIndex } from "./ids";
import { isKnownTool } from "./tools";
import type { FlagKind, HonestyFlag, TailoredContent } from "./schema";

// Rule-based honesty validator: everything in the tailored resume must be
// traceable to the profile. Claude's semantic review (validateWithClaude)
// adds a second layer on top of this.

export function flagId(path: string, kind: FlagKind, text: string): string {
  return createHash("sha1").update(`${path}|${kind}|${text.toLowerCase()}`).digest("hex").slice(0, 12);
}

function flag(path: string, kind: FlagKind, text: string, message: string, origin: HonestyFlag["origin"] = "rules"): HonestyFlag {
  return { id: flagId(path, kind, text), path, kind, text, message, origin, dismissed: false };
}

/** All text in the profile, for "does this appear anywhere" checks. */
export function profileText(profile: Profile, prefs?: Pick<Preferences, "targetTitles">): string {
  return [
    profile.name,
    profile.title,
    profile.summary,
    ...profile.skills.hard,
    ...profile.skills.soft,
    ...profile.languages.map((l) => l.language),
    ...profile.experience.flatMap((e) => [e.role, e.company, e.location, e.startDate, e.endDate, ...e.achievements]),
    ...profile.education.flatMap((e) => [e.degree, e.field, e.institution, e.location, e.startDate, e.endDate, e.details]),
    ...profile.certifications.flatMap((c) => [c.name, c.issuer, c.date]),
    ...profile.projects.flatMap((p) => [p.name, p.description, p.link, ...p.technologies]),
    ...(prefs?.targetTitles ?? []),
  ].join("\n");
}

// --- numbers -----------------------------------------------------------------

const NUMBER = /[0-9٠-٩][0-9٠-٩.,]*/g;

function numbersIn(text: string): string[] {
  return (text.match(NUMBER) ?? [])
    .map((n) => n.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[.,]+$/, "").replace(/[.,]/g, ""))
    .filter(Boolean);
}

// --- technical terms -----------------------------------------------------------

// Words that look like tools, technologies or acronyms: "TypeScript", "AWS",
// "Node.js", "C#", "S3", "k8s". Ordinary words (in any language) don't match,
// so translation and rephrasing don't raise flags.
const TERM = /(?<![\p{L}\p{N}])[\p{L}\p{N}][\p{L}\p{N}.+#/-]*[\p{L}\p{N}+#]/gu;

export function looksTechnical(word: string): boolean {
  if (word.length < 2 || !/\p{L}/u.test(word)) return false;
  if (isKnownTool(word)) return true; // Kubernetes, Docker, Figma…
  if (/[.+#]/.test(word)) return true; // Node.js, C#, C++
  // Judge each part of a compound on its own: "Frontend-Entwicklerin" is two ordinary words.
  return word.split(/[-/]/).some((part) => {
    if (part.length < 2 || !/\p{L}/u.test(part)) return false;
    if (/^\p{Lu}[\p{Lu}\d]+s?$/u.test(part)) return true; // AWS, SQL, APIs, S3
    if (/\p{Ll}/u.test(part) && /\p{Lu}/u.test(part.slice(1))) return true; // TypeScript, GraphQL, iOS
    return /\d/.test(part); // k8s, ES6, Python3
  });
}

function normalizedSet(text: string): Set<string> {
  const set = new Set<string>();
  for (const t of keywordTokens(text)) set.add(t);
  for (const w of text.toLowerCase().split(/[^\p{L}\p{N}.+#]+/u)) if (w) set.add(w.replace(/\.$/, ""));
  return set;
}

function termKnown(term: string, known: Set<string>): boolean {
  const lower = term.toLowerCase().replace(/\.$/, "");
  if (known.has(lower)) return true;
  // "APIs" -> "API", "Node.js" -> "nodejs"
  const tokens = keywordTokens(term);
  if (tokens.length && tokens.every((t) => known.has(t) || known.has(t.replace(/s$/, "")))) return true;
  return lower.endsWith("s") && known.has(lower.slice(0, -1));
}

function unknownTerms(text: string, known: Set<string>): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(TERM)) {
    const word = m[0];
    if (looksTechnical(word) && !termKnown(word, known)) out.add(word);
  }
  return [...out];
}

// --- validator -----------------------------------------------------------------

export interface ValidationInput {
  profile: Profile;
  prefs: Pick<Preferences, "targetTitles">;
  content: TailoredContent;
  /** The job posting text, to say when a new term was copied from it. */
  posting: string;
}

export function validateRules({ profile, prefs, content, posting }: ValidationInput): HonestyFlag[] {
  const flags: HonestyFlag[] = [];
  const allText = profileText(profile, prefs);
  const known = normalizedSet(allText);
  const knownNumbers = new Set(numbersIn(allText));
  const postingKnown = normalizedSet(posting);
  const bullets = bulletIndex(profile);

  const termMessage = (term: string) =>
    termKnown(term, postingKnown)
      ? `"${term}" is from the job posting but not in your profile. Only keep it if you really have this skill (then add it to your profile).`
      : `"${term}" isn't in your profile.`;

  const checkText = (path: string, text: string, allowedNumbers: Set<string> = knownNumbers) => {
    for (const n of numbersIn(text)) {
      if (!allowedNumbers.has(n)) flags.push(flag(path, "number", n, `The number "${n}" isn't in your profile.`));
    }
    for (const term of unknownTerms(text, known)) flags.push(flag(path, "term", term, termMessage(term)));
  };

  // Headline: may reword your title or a target title, but not add seniority.
  const titleWords = normalizedSet([profile.title, ...profile.experience.map((e) => e.role), ...prefs.targetTitles].join(" "));
  for (const word of keywordTokens(content.headline)) {
    if (SENIORITY_WORDS.has(word) && !titleWords.has(word)) {
      flags.push(flag("headline", "headline", word, `"${word}" claims a seniority that isn't in your titles or target titles.`));
    }
  }
  checkText("headline", content.headline);

  checkText("summary", content.summary);

  // Skills: each must be one of yours (or appear in your profile text).
  const skillSet = new Set([...profile.skills.hard, ...profile.skills.soft].map((s) => s.trim().toLowerCase()));
  for (const skill of content.skills) {
    const lower = skill.toLowerCase();
    const inText = ` ${keywordTokens(allText).join(" ")} `.includes(` ${keywordTokens(skill).join(" ")} `);
    if (!skillSet.has(lower) && !inText) {
      flags.push(flag("skills", "skill", skill, termKnown(skill, postingKnown)
        ? `"${skill}" is from the job posting but not one of your skills.`
        : `"${skill}" isn't one of your skills.`));
    }
  }

  // Bullets: must cite bullets of the same role; numbers must come from those bullets.
  content.experience.forEach((exp, expIndex) => {
    if (!exp.include) return;
    exp.bullets.forEach((bullet, b) => {
      const path = `experience.${exp.id}.${b}`;
      const sources = bullet.sourceIds.map((id) => bullets.get(id)).filter((s) => s !== undefined);
      if (sources.length === 0) {
        flags.push(flag(path, "source", bullet.text, "This bullet isn't based on any bullet in your profile."));
      } else if (sources.some((s) => s.exp !== expIndex)) {
        flags.push(flag(path, "source", bullet.text, "This bullet uses an achievement from a different role."));
      }
      const sourceText = sources.map((s) => s.text).join("\n");
      const role = profile.experience[expIndex];
      const allowed = new Set(numbersIn([sourceText, role?.startDate, role?.endDate].join(" ")));
      for (const n of numbersIn(bullet.text)) {
        if (!allowed.has(n)) {
          flags.push(flag(path, "number", n, knownNumbers.has(n)
            ? `The number "${n}" isn't in the source bullet for this role.`
            : `The number "${n}" isn't in your profile.`));
        }
      }
      for (const term of unknownTerms(bullet.text, known)) flags.push(flag(path, "term", term, termMessage(term)));
    });
  });

  for (const p of content.projects) {
    if (p.include) checkText(`projects.${p.id}`, p.description);
  }

  return dedupe(flags);
}

function dedupe(flags: HonestyFlag[]): HonestyFlag[] {
  const seen = new Set<string>();
  return flags.filter((f) => !seen.has(f.id) && seen.add(f.id));
}

/** The text at a flag's path, to check whether a flagged quote is still there. */
export function textAtPath(content: TailoredContent, path: string): string {
  if (path === "headline") return content.headline;
  if (path === "summary") return content.summary;
  if (path === "skills") return content.skills.join("\n");
  const [section, id, index] = path.split(".");
  if (section === "experience") {
    const exp = content.experience.find((e) => e.id === id);
    if (!exp) return "";
    return index === undefined ? exp.bullets.map((b) => b.text).join("\n") : (exp.bullets[Number(index)]?.text ?? "");
  }
  if (section === "projects") return content.projects.find((p) => p.id === id)?.description ?? "";
  return "";
}

/**
 * Recompute rule flags after an edit; keep Claude's flags whose quote is still
 * in the resume; keep dismissals.
 */
export function mergeFlags(fresh: HonestyFlag[], previous: HonestyFlag[], content: TailoredContent): HonestyFlag[] {
  const dismissed = new Set(previous.filter((f) => f.dismissed).map((f) => f.id));
  const squash = (s: string) => s.toLowerCase().replace(/\s+/g, " ");
  const kept = previous.filter(
    (f) =>
      f.path === REVIEW_FAILED_PATH ||
      (f.origin === "claude" && squash(textAtPath(content, f.path)).includes(squash(f.text))),
  );
  return dedupe([...fresh, ...kept]).map((f) => ({ ...f, dismissed: dismissed.has(f.id) }));
}

/** Path of the notice shown when the Claude review couldn't run; kept until dismissed. */
export const REVIEW_FAILED_PATH = "review";

export { flag as makeFlag };
