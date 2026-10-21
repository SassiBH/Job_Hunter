"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Alert, Card, Spinner } from "@/components/ui";
import { apiFetch } from "@/lib/fetcher";
import { formatSalary, timeAgo } from "@/lib/format";
import type { Evidence } from "@/lib/classify/types";
import type { JobDetail } from "@/lib/jobs/query";
import { TrackerControl } from "@/components/applications/TrackerControl";
import { ClassificationBadges } from "./ClassificationBadges";
import { Badge, SourceLink } from "./JobCard";
import { scoreTone, SkillTags } from "./MatchBits";
import { useSources } from "./useSources";

const FIELD_LABELS: Record<Evidence["field"], string> = {
  workMode: "Work mode",
  arrangement: "Arrangement",
  country: "Country",
  remoteScope: "Who can apply",
  eligibility: "Your eligibility",
  visa: "Visa sponsorship",
};

const METHOD_LABELS: Record<Evidence["method"], string> = {
  api_flag: "source data",
  location: "location field",
  title: "job title",
  description: "description",
  source_default: "source default",
  preferences: "your profile",
  claude: "Claude",
};

const CONFIDENCE_TONE: Record<Evidence["confidence"], "green" | "amber" | "slate"> = {
  high: "green",
  medium: "amber",
  low: "slate",
};

function MatchCard({ job }: { job: JobDetail }) {
  const m = job.match;
  if (!m) {
    return (
      <Card title="Match">
        <p className="text-sm text-slate-500">
          Not scored by Claude yet
          {job.prefilterScore != null && ` (keyword relevance ${Math.round(job.prefilterScore)}%)`}. Use “Score top
          matches” on the Jobs page.
        </p>
      </Card>
    );
  }
  return (
    <Card
      title="Match"
      description={`Scored by Claude ${timeAgo(m.scoredAt)}`}
      actions={
        <span className={`rounded-lg px-3 py-1.5 text-2xl font-semibold tabular-nums ${scoreTone(m.score)}`}>{m.score}</span>
      }
    >
      {m.outdated && (
        <div className="mb-3">
          <Alert tone="warning">Your profile or this listing changed since this score. It will be re-scored on the next scoring run.</Alert>
        </div>
      )}
      <p className="text-sm leading-relaxed text-slate-700">{m.explanation}</p>
      {m.matchedSkills.length > 0 && (
        <div className="mt-4">
          <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">You have</p>
          <div className="flex flex-wrap gap-1.5">
            <SkillTags skills={m.matchedSkills} tone="match" />
          </div>
        </div>
      )}
      {m.missingSkills.length > 0 && (
        <div className="mt-3">
          <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">Missing or not shown in your profile</p>
          <div className="flex flex-wrap gap-1.5">
            <SkillTags skills={m.missingSkills} tone="missing" />
          </div>
        </div>
      )}
    </Card>
  );
}

/** Every label with the sentence that justified it, so it can be checked. */
function EvidenceCard({ job }: { job: JobDetail }) {
  if (!job.classifiedAt) {
    return (
      <Card title="Classification">
        <p className="text-sm text-slate-500">Not classified yet. Run a search or “Re-run classification” on the Jobs page.</p>
      </Card>
    );
  }
  return (
    <Card title="Classification" description={`Why each label was assigned · ${timeAgo(job.classifiedAt)}`}>
      <dl className="space-y-3">
        {job.evidence.map((e, i) => (
          <div key={i} className="rounded-md border border-slate-100 bg-slate-50 p-3">
            <dt className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-medium text-slate-800">{FIELD_LABELS[e.field]}:</span>
              <span className="text-slate-700">{e.label}</span>
              <span className="text-xs text-slate-400">via {METHOD_LABELS[e.method]}</span>
              <Badge tone={CONFIDENCE_TONE[e.confidence]}>{e.confidence} confidence</Badge>
            </dt>
            <dd className="mt-1 text-sm text-slate-600">
              {e.method === "description" || e.method === "claude" ? <q className="italic">{e.text}</q> : e.text}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

export function JobDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { nameOf } = useSources();
  const [job, setJob] = useState<JobDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<JobDetail>(`/api/jobs/${id}`).then(setJob).catch((e: Error) => setError(e.message));
  }, [id]);

  const back = (
    <Link href="/jobs" className="text-sm text-indigo-600 hover:underline" onClick={(e) => {
      // Return to the filtered list when we came from it.
      if (window.history.length > 1) {
        e.preventDefault();
        window.history.back();
      }
    }}>
      ← Back to jobs
    </Link>
  );

  if (error) {
    return (
      <div className="space-y-4">
        {back}
        <Alert tone="error">{error}</Alert>
      </div>
    );
  }
  if (!job) {
    return (
      <p className="flex items-center gap-2 text-sm text-slate-500">
        <Spinner /> Loading…
      </p>
    );
  }

  const salary = formatSalary(job);

  return (
    <div className="space-y-6">
      {back}
      <div>
        <h1 className="text-2xl font-semibold">{job.title}</h1>
        <p className="mt-1 text-slate-600">
          {job.company} · {job.location}
        </p>
        <p className="mt-1 text-sm text-slate-400">
          {job.postedAt ? `Posted ${timeAgo(job.postedAt)}` : `First seen ${timeAgo(job.firstSeenAt)}`}
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <ClassificationBadges job={job} />
          {salary && <Badge>{salary}</Badge>}
          {job.jobTypes.map((t) => (
            <Badge key={t}>{t}</Badge>
          ))}
        </div>
      </div>

      <Card title="Apply" actions={<TrackerControl offerId={job.id} />}>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/jobs/${job.id}/letter`}
            className="inline-flex items-center rounded-md bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            Cover letter
          </Link>
          <Link
            href={`/jobs/${job.id}/resume`}
            className="inline-flex items-center rounded-md border border-indigo-600 px-3 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-50"
          >
            Tailored resume
          </Link>
        </div>
      </Card>

      <Card title="Where to apply" description="Offers link back to the site that published them.">
        <ul className="space-y-1">
          {job.sources.map((s) => (
            <li key={`${s.source}-${s.externalId}`}>
              <SourceLink url={s.url} name={nameOf(s.source)} />
            </li>
          ))}
        </ul>
      </Card>

      <MatchCard job={job} />

      <EvidenceCard job={job} />

      <Card title="Description">
        <div className="whitespace-pre-line text-sm leading-relaxed text-slate-700">
          {job.description || "The source did not include a description."}
        </div>
        {job.tags.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {job.tags.map((t) => (
              <Badge key={t}>{t}</Badge>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
