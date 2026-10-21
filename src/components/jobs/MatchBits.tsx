import type { JobMatch } from "@/lib/jobs/query";

export function scoreTone(score: number) {
  if (score >= 85) return "bg-emerald-600 text-white";
  if (score >= 70) return "bg-emerald-100 text-emerald-800";
  if (score >= 50) return "bg-amber-100 text-amber-800";
  return "bg-slate-200 text-slate-700";
}

/** The score pill on a job card; falls back to the free keyword score. */
export function ScorePill({ match, prefilterScore }: { match: JobMatch | null; prefilterScore: number | null }) {
  if (match) {
    return (
      <span
        title={match.outdated ? "Your profile or the listing changed since this score" : "Claude match score"}
        className={`inline-flex min-w-10 items-center justify-center rounded-md px-2 py-1 text-sm font-semibold tabular-nums ${scoreTone(match.score)} ${match.outdated ? "opacity-60" : ""}`}
      >
        {match.score}
        {match.outdated && <span className="ml-0.5 text-xs">*</span>}
      </span>
    );
  }
  if (prefilterScore == null) return null;
  return (
    <span title="Keyword relevance (not scored by Claude yet)" className="text-xs tabular-nums text-slate-400">
      keywords {Math.round(prefilterScore)}%
    </span>
  );
}

export function SkillTags({ skills, tone, limit }: { skills: string[]; tone: "match" | "missing"; limit?: number }) {
  const shown = limit ? skills.slice(0, limit) : skills;
  const style = tone === "match" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700";
  return (
    <>
      {shown.map((s) => (
        <span key={s} className={`inline-flex items-center rounded px-2 py-0.5 text-xs ${style}`}>
          {tone === "match" ? "✓ " : "✗ "}
          {s}
        </span>
      ))}
      {limit && skills.length > limit && <span className="text-xs text-slate-400">+{skills.length - limit} more</span>}
    </>
  );
}
