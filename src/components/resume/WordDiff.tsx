"use client";

import { diffWordsWithSpace } from "diff";

/**
 * Show one side of a word diff: the original with removed words struck
 * through, or the tailored text with added words highlighted.
 */
export function WordDiff({ original, tailored, side }: { original: string; tailored: string; side: "original" | "tailored" }) {
  const parts = diffWordsWithSpace(original, tailored);
  return (
    <span>
      {parts.map((part, i) => {
        if (side === "original") {
          if (part.added) return null;
          if (part.removed) return <del key={i} className="bg-rose-50 text-rose-700 decoration-rose-400">{part.value}</del>;
        } else {
          if (part.removed) return null;
          if (part.added) return <ins key={i} className="bg-emerald-50 text-emerald-800 no-underline">{part.value}</ins>;
        }
        return <span key={i}>{part.value}</span>;
      })}
    </span>
  );
}
