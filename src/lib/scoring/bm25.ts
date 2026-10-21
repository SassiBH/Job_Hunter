// Minimal BM25 (Okapi) with weighted query terms. Used as a free pre-filter so
// only the most relevant offers are sent to Claude.

export interface WeightedTerm {
  term: string;
  weight: number;
}

export interface Bm25Options {
  k1?: number;
  b?: number;
}

/** Score each tokenized document against the weighted query. */
export function bm25(docs: string[][], query: WeightedTerm[], { k1 = 1.2, b = 0.75 }: Bm25Options = {}): number[] {
  const n = docs.length;
  if (n === 0 || query.length === 0) return docs.map(() => 0);

  const avgLength = docs.reduce((sum, d) => sum + d.length, 0) / n || 1;
  const termFreqs = docs.map((doc) => {
    const tf = new Map<string, number>();
    for (const token of doc) tf.set(token, (tf.get(token) ?? 0) + 1);
    return tf;
  });

  // Merge duplicate query terms, keeping the highest weight.
  const terms = new Map<string, number>();
  for (const { term, weight } of query) terms.set(term, Math.max(weight, terms.get(term) ?? 0));

  const idf = new Map<string, number>();
  for (const term of terms.keys()) {
    const df = termFreqs.reduce((count, tf) => count + (tf.has(term) ? 1 : 0), 0);
    // BM25+ style floor: never negative, so very common terms still count a little.
    idf.set(term, Math.log(1 + (n - df + 0.5) / (df + 0.5)));
  }

  return termFreqs.map((tf, i) => {
    const lengthNorm = k1 * (1 - b + (b * docs[i].length) / avgLength);
    let score = 0;
    for (const [term, weight] of terms) {
      const f = tf.get(term);
      if (!f) continue;
      score += weight * idf.get(term)! * ((f * (k1 + 1)) / (f + lengthNorm));
    }
    return score;
  });
}

/** Scale scores to 0-100 relative to the best one. */
export function normalizeScores(scores: number[]): number[] {
  const max = Math.max(0, ...scores);
  return scores.map((s) => (max > 0 ? Math.round((s / max) * 1000) / 10 : 0));
}
