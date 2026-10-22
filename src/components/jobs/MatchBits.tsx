import type { JobMatch } from "@/lib/jobs/query";

export function scoreTone(score: number) {
  if (score >= 85) return "bg-success text-on-primary";
  if (score >= 70) return "bg-success-soft text-success";
  if (score >= 50) return "bg-warn-soft text-warn";
  return "bg-chip text-fg";
}

/** The score pill on a job card; falls back to the free keyword score. */
export function ScorePill({ match, prefilterScore }: { match: JobMatch | null; prefilterScore: number | null }) {
  if (match) {
    return (
      <span
        title={match.outdated ? "Your profile or the listing changed since this score" : "AI match score"}
        className={`inline-flex min-w-10 items-center justify-center rounded-md px-2 py-1 text-sm font-semibold tabular-nums ${scoreTone(match.score)} ${match.outdated ? "opacity-60" : ""}`}
      >
        {match.score}
        {match.outdated && <span className="ml-0.5 text-xs">*</span>}
      </span>
    );
  }
  if (prefilterScore == null) return null;
  return (
    <span title="Keyword relevance (not scored by AI yet)" className="text-xs tabular-nums text-faint">
      keywords {Math.round(prefilterScore)}%
    </span>
  );
}

export function SkillTags({ skills, tone, limit }: { skills: string[]; tone: "match" | "missing"; limit?: number }) {
  const shown = limit ? skills.slice(0, limit) : skills;
  const style = tone === "match" ? "bg-success-soft text-success" : "bg-danger-soft text-danger";
  return (
    <>
      {shown.map((s) => (
        <span key={s} className={`inline-flex items-center rounded px-2 py-0.5 text-xs ${style}`}>
          {tone === "match" ? "✓ " : "✗ "}
          {s}
        </span>
      ))}
      {limit && skills.length > limit && <span className="text-xs text-faint">+{skills.length - limit} more</span>}
    </>
  );
}
