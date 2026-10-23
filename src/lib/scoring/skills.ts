import { stripDiacritics } from "@/lib/search/normalize";

// Free, local skill matching between your profile and a posting (no AI).
// Matched: your hard skills the posting mentions. Missing: well-known skills
// the posting mentions that your profile doesn't list. Names that are also
// everyday words ("Go", "Rust", "Swift", "Express", "Spring") are left out of
// the vocabulary, so they are only ever matched, never reported missing.

/** Display name, then the other spellings that count as the same skill. */
const VOCABULARY: string[][] = [
  ["JavaScript", "js", "ecmascript"], ["TypeScript", "ts"], ["Python"], ["Java", "j2ee", "java ee", "jee"], ["Kotlin"], ["Scala"], ["PHP"],
  ["Ruby"], ["C#", "csharp"], ["C++", "cpp"], ["Golang"], ["Elixir"], ["Dart"], ["SQL"], ["HTML", "html5"], ["CSS", "css3"],
  ["React", "reactjs", "react.js"], ["React Native"], ["Next.js", "nextjs"], ["Vue", "vuejs", "vue.js"], ["Nuxt", "nuxtjs"],
  ["Angular", "angularjs"], ["Svelte"], ["Redux"], ["jQuery"], ["Tailwind", "tailwindcss"], ["Sass", "scss"],
  ["Node.js", "nodejs", "node"], ["NestJS"], ["Deno"], ["Django"], ["Flask"], ["FastAPI"], ["Rails", "ruby on rails"],
  ["Laravel"], ["Symfony"], [".NET", "dotnet", "asp.net"], ["Spring Boot"], ["GraphQL"], ["gRPC"], ["REST API", "rest apis", "restful"],
  ["PostgreSQL", "postgres"], ["MySQL"], ["MariaDB"], ["MongoDB"], ["Redis"], ["Elasticsearch"], ["DynamoDB"], ["SQLite"],
  ["Prisma"], ["TypeORM"], ["Kafka"], ["RabbitMQ"],
  ["AWS", "amazon web services"], ["GCP", "google cloud"], ["Azure"], ["Docker"], ["Kubernetes", "k8s"], ["Terraform"],
  ["CI/CD", "ci cd"], ["GitHub Actions"], ["Jenkins"], ["Linux"], ["Git"],
  ["Jest"], ["Cypress"], ["Playwright"], ["Vitest"], ["Storybook"], ["Webpack"], ["Vite"],
  ["Flutter"], ["Swift UI", "swiftui"], ["Android"], ["iOS"],
  ["Figma"], ["Firebase"], ["Supabase"], ["WordPress"], ["Shopify"],
  ["Pandas"], ["PyTorch"], ["TensorFlow"], ["Machine Learning", "ml"], ["LLM", "llms"],
  ["Microservices"], ["Agile"], ["Scrum"],
];

/** Programming languages: a posting built on one you don't use is a poor fit, whatever else matches. */
const LANGUAGES = new Set(["JavaScript", "TypeScript", "Python", "Java", "Kotlin", "Scala", "PHP", "Ruby", "C#", "C++", "Golang", "Elixir", "Dart"]);

/** Knowing a framework means knowing what it is built on: React → JavaScript, Symfony → PHP, Spring Boot → Java. */
const IMPLIES: Record<string, string[]> = {
  TypeScript: ["JavaScript"],
  React: ["JavaScript"], "React Native": ["React", "JavaScript"], "Next.js": ["React", "JavaScript"], Redux: ["React", "JavaScript"],
  Vue: ["JavaScript"], Nuxt: ["Vue", "JavaScript"], Svelte: ["JavaScript"], jQuery: ["JavaScript"],
  Angular: ["TypeScript", "JavaScript"], NestJS: ["Node.js", "TypeScript", "JavaScript"], "Node.js": ["JavaScript"], Deno: ["TypeScript", "JavaScript"],
  Django: ["Python"], Flask: ["Python"], FastAPI: ["Python"], Pandas: ["Python"], PyTorch: ["Python"], TensorFlow: ["Python"],
  Rails: ["Ruby"], Laravel: ["PHP"], Symfony: ["PHP"], ".NET": ["C#"], "C#": [".NET"], "Spring Boot": ["Java"], Flutter: ["Dart"],
  PostgreSQL: ["SQL"], MySQL: ["SQL"], MariaDB: ["SQL"], SQLite: ["SQL"], Sass: ["CSS"], Tailwind: ["CSS"],
};

/** Lowercase, no accents, punctuation kept only where it is part of a name (c#, c++, .net, next.js). */
function normalize(text: string): string {
  return stripDiacritics(text).toLowerCase();
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whole-word (or whole-name) match, so "Java" doesn't match "JavaScript" and "C" doesn't match "CSS". */
function nameRegex(name: string): RegExp {
  const words = normalize(name).trim().split(/[\s/-]+/).map(escape).join("[\\s/-]*");
  return new RegExp(`(?<![\\p{L}\\p{N}+#.])${words}(?![\\p{L}\\p{N}+#])`, "u");
}

/** Comparable key: "Next.js", "NextJS" and "nextjs" are the same skill. */
const key = (s: string) => normalize(s).replace(/[^\p{L}\p{N}#+]/gu, "");

const ENTRIES = VOCABULARY.map(([name, ...aliases]) => ({
  name,
  keys: new Set([name, ...aliases].map(key)),
  patterns: [name, ...aliases].filter((a) => a.length > 1).map(nameRegex),
}));

type Entry = (typeof ENTRIES)[number];

/** Vocabulary entries a profile skill stands for: by spelling ("NodeJS"), else by the names inside it ("Next.js 14", "Agile Scrum"). */
function entriesFor(skill: string): Entry[] {
  const k = key(skill);
  const exact = ENTRIES.find((e) => e.keys.has(k));
  return exact ? [exact] : ENTRIES.filter((e) => e.patterns.some((re) => re.test(normalize(skill))));
}

/** Vocabulary names you know, directly or through what your frameworks are built on. */
export function knownSkills(profileSkills: string[]): Set<string> {
  const known = new Set<string>();
  for (const skill of profileSkills) {
    for (const entry of entriesFor(skill.trim())) {
      known.add(entry.name);
      for (const implied of IMPLIES[entry.name] ?? []) known.add(implied);
    }
  }
  return known;
}

/** Vocabulary names that appear in a text. */
function skillsIn(text: string): string[] {
  const t = normalize(text);
  return ENTRIES.filter((e) => e.patterns.some((re) => re.test(t))).map((e) => e.name);
}

export interface SkillMatch {
  matched: string[];
  missing: string[];
}

/** `profileSkills` as written in your profile; `offerText` is title, tags and description. */
export function matchSkills(profileSkills: string[], offerText: string): SkillMatch {
  const text = normalize(offerText);
  const yours = profileSkills.map((s) => s.trim()).filter(Boolean);
  const known = knownSkills(yours);

  const matched = new Map<string, string>();
  for (const skill of yours) {
    // A vocabulary skill also matches by its other spellings ("Node.js" in your profile, "NodeJS" in the posting).
    const entry = ENTRIES.find((e) => e.keys.has(key(skill)));
    const patterns = entry ? entry.patterns : [nameRegex(skill)];
    if (skill.length > 1 && patterns.some((re) => re.test(text))) matched.set(key(skill), skill);
  }

  // Not missing when you know it through a framework (JavaScript, if you list React).
  const missing = skillsIn(offerText).filter((name) => !known.has(name));
  return { matched: [...matched.values()], missing };
}

export interface TechFit {
  /** Technologies named in the job title that you know / don't know. */
  titleKnown: string[];
  titleUnknown: string[];
  /** 0.3–1.1, multiplied into the keyword score. */
  factor: number;
}

/**
 * How well the posting's technologies fit yours. The title names the stack the
 * job is about ("Développeur Java React"), so an unknown technology there,
 * above all a programming language, weighs much more than one in the body.
 */
export function techFit(profileSkills: string[], offer: { title: string; description: string }): TechFit {
  const known = knownSkills(profileSkills);
  const inTitle = skillsIn(offer.title);
  const titleKnown = inTitle.filter((s) => known.has(s));
  const titleUnknown = inTitle.filter((s) => !known.has(s));
  const unknownLanguage = titleUnknown.some((s) => LANGUAGES.has(s));

  let title = titleKnown.length ? 1.1 : 1;
  if (titleUnknown.length) {
    if (titleKnown.length === 0) title = unknownLanguage ? 0.3 : 0.5;
    else title = unknownLanguage ? 0.45 : 0.8;
  }

  // Body: share of the posting's technologies you know; neutral when it names none.
  const inBody = skillsIn(offer.description);
  const share = inBody.length ? inBody.filter((s) => known.has(s)).length / inBody.length : 1;
  const body = 0.7 + 0.3 * share;

  return { titleKnown, titleUnknown, factor: Math.round(title * body * 1000) / 1000 };
}
