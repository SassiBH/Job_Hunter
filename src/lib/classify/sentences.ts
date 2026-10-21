const MAX_EVIDENCE_LENGTH = 300;

/** Split plain text into sentences / bullet lines. */
export function splitSentences(text: string): string[] {
  return text
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=[.!?])\s+(?=[A-ZÀ-ÖØ-Þ"“(•])/))
    .map((s) => s.replace(/^•\s*/, "").trim())
    .filter(Boolean);
}

export function trimEvidence(sentence: string): string {
  return sentence.length > MAX_EVIDENCE_LENGTH ? `${sentence.slice(0, MAX_EVIDENCE_LENGTH - 1)}…` : sentence;
}

/** First sentence matching `pattern`, with the match itself. */
export function findSentence(
  sentences: string[],
  pattern: RegExp,
): { sentence: string; match: RegExpExecArray } | null {
  for (const sentence of sentences) {
    const match = pattern.exec(sentence);
    if (match) return { sentence, match };
  }
  return null;
}
