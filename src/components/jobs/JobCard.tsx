import Link from "next/link";
import { formatSalary, timeAgo } from "@/lib/format";
import type { JobSummary } from "@/lib/jobs/query";
import { ClassificationBadges } from "./ClassificationBadges";
import { ScorePill, SkillTags } from "./MatchBits";

export function Badge({
  children,
  tone = "slate",
}: {
  children: React.ReactNode;
  tone?: "slate" | "green" | "indigo" | "amber" | "red";
}) {
  const tones = {
    slate: "bg-surface-2 text-fg",
    green: "bg-success-soft text-success",
    indigo: "bg-primary-soft text-primary-strong",
    amber: "bg-warn-soft text-warn",
    red: "bg-danger-soft text-danger",
  };
  return <span className={`inline-flex items-center rounded px-2 py-0.5 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

/** Link back to the listing on its source, as the source terms require. */
export function SourceLink({ url, name }: { url: string; name: string }) {
  return (
    <a href={url} target="_blank" rel="noopener" className="text-sm font-medium text-primary hover:underline">
      View on {name} ↗
    </a>
  );
}

export function JobCard({ job, nameOf }: { job: JobSummary; nameOf: (id: string) => string }) {
  const salary = formatSalary(job);
  const otherSources = job.sources.filter((s) => s.source !== job.source);
  return (
    <li className="animate-rise rounded-xl border border-line bg-surface p-4 shadow-card transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-pop motion-reduce:hover:translate-y-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <Link href={`/jobs/${job.id}`} className="text-base font-semibold text-fg hover:text-primary-hover">
            {job.title}
          </Link>
          <p className="text-sm text-muted">
            {job.company} · {job.location}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <ScorePill match={job.match} prefilterScore={job.prefilterScore} />
          <span className="text-xs text-faint">{timeAgo(job.postedAt ?? job.firstSeenAt)}</span>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        <ClassificationBadges job={job} />
        {salary && <Badge>{salary}</Badge>}
        {job.jobTypes.slice(0, 2).map((t) => (
          <Badge key={t}>{t}</Badge>
        ))}
      </div>

      {job.match ? (
        <>
          <p className="mt-2 line-clamp-2 text-sm text-muted">{job.match.explanation}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <SkillTags skills={job.match.matchedSkills} tone="match" limit={5} />
            <SkillTags skills={job.match.missingSkills} tone="missing" limit={3} />
          </div>
        </>
      ) : (
        job.snippet && <p className="mt-2 line-clamp-2 text-sm text-muted">{job.snippet}</p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
        <SourceLink url={job.url} name={nameOf(job.source)} />
        {otherSources.length > 0 && (
          <span className="text-xs text-faint">
            also on {otherSources.map((s) => nameOf(s.source)).join(", ")}
          </span>
        )}
      </div>
    </li>
  );
}
