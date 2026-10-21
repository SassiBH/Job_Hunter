// Lightweight honesty check for generated text: numbers ("5 years", "40%",
// "2019") are the easiest facts to invent, so flag any that appear in neither
// the profile nor the job posting. The full validator for resumes is phase 6.

export interface LetterWarning {
  kind: "number";
  text: string;
  message: string;
}

// Western and Arabic-Indic digits, with optional separators and suffixes.
const NUMBER = /[0-9٠-٩][0-9٠-٩.,]*\s*(?:%|\+|k\b|K\b)?/g;

function normalizeNumber(n: string): string {
  return n
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[.,\s%+kK]+$/, "")
    .replace(/[.,]/g, "");
}

export function findUnsupportedNumbers(text: string, sources: string[]): LetterWarning[] {
  const known = new Set<string>();
  for (const source of sources) for (const m of source.match(NUMBER) ?? []) known.add(normalizeNumber(m));

  const warnings: LetterWarning[] = [];
  const seen = new Set<string>();
  for (const m of text.match(NUMBER) ?? []) {
    const n = normalizeNumber(m);
    if (!n || known.has(n) || seen.has(n)) continue;
    seen.add(n);
    // Show the number in context so it's easy to find.
    const index = text.indexOf(m);
    const context = text.slice(Math.max(0, index - 40), index + m.length + 40).replace(/\s+/g, " ").trim();
    warnings.push({
      kind: "number",
      text: m.trim(),
      message: `"${m.trim()}" isn't in your profile or the job posting: “…${context}…”`,
    });
  }
  return warnings;
}
