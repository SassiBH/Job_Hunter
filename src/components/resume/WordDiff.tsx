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
          if (part.removed) return <del key={i} className="bg-danger-soft text-danger decoration-danger">{part.value}</del>;
        } else {
          if (part.removed) return null;
          if (part.added) return <ins key={i} className="bg-success-soft text-success no-underline">{part.value}</ins>;
        }
        return <span key={i}>{part.value}</span>;
      })}
    </span>
  );
}
