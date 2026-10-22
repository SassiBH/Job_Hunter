import { stripDiacritics } from "@/lib/search/normalize";

// Free, local skill matching between your profile and a posting (no AI).
// Matched: your hard skills the posting mentions. Missing: well-known skills
// the posting mentions that your profile doesn't list. Names that are also
// everyday words ("Go", "Rust", "Swift", "Express", "Spring") are left out of
// the vocabulary, so they are only ever matched, never reported missing.

/** Display name, then the other spellings that count as the same skill. */
const VOCABULARY: string[][] = [
  ["JavaScript", "js", "ecmascript"], ["TypeScript", "ts"], ["Python"], ["Java"], ["Kotlin"], ["Scala"], ["PHP"],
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

export interface SkillMatch {
  matched: string[];
  missing: string[];
}

/** `profileSkills` as written in your profile; `offerText` is title, tags and description. */
export function matchSkills(profileSkills: string[], offerText: string): SkillMatch {
  const text = normalize(offerText);
  const yours = profileSkills.map((s) => s.trim()).filter(Boolean);
  const yourKeys = new Set(yours.map(key));

  const matched = new Map<string, string>();
  for (const skill of yours) {
    // A vocabulary skill also matches by its other spellings ("Node.js" in your profile, "NodeJS" in the posting).
    const entry = ENTRIES.find((e) => e.keys.has(key(skill)));
    const patterns = entry ? entry.patterns : [nameRegex(skill)];
    if (skill.length > 1 && patterns.some((re) => re.test(text))) matched.set(key(skill), skill);
  }

  const missing: string[] = [];
  for (const entry of ENTRIES) {
    if ([...entry.keys].some((k) => yourKeys.has(k))) continue;
    if (entry.patterns.some((re) => re.test(text))) missing.push(entry.name);
  }
  return { matched: [...matched.values()], missing };
}
