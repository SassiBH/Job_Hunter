export function scoreTone(score: number) {
  if (score >= 85) return "bg-success text-on-primary";
  if (score >= 70) return "bg-success-soft text-success";
  if (score >= 50) return "bg-warn-soft text-warn";
  return "bg-chip text-fg";
}

/** Keyword match, 0–100 relative to your best offer (free, computed locally). */
export function ScorePill({ score }: { score: number | null }) {
  if (score == null) return null;
  return (
    <span
      title="Keyword match with your profile, relative to your best offer"
      className={`inline-flex min-w-10 items-center justify-center rounded-md px-2 py-1 text-sm font-semibold tabular-nums ${scoreTone(score)}`}
    >
      {Math.round(score)}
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
