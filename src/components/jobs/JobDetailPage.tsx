"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Alert, Card, Spinner } from "@/components/ui";
import { apiFetch } from "@/lib/fetcher";
import { formatSalary, timeAgo } from "@/lib/format";
import type { JobDetail } from "@/lib/jobs/query";
import { Badge, SourceLink } from "./JobCard";
import { useSources } from "./useSources";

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
          {job.remoteHint === true && <Badge tone="indigo">Remote</Badge>}
          {job.remoteHint === false && <Badge>On-site / hybrid (source flag)</Badge>}
          {job.visaHint === true && <Badge tone="green">Visa sponsorship (source flag)</Badge>}
          {salary && <Badge>{salary}</Badge>}
          {job.jobTypes.map((t) => (
            <Badge key={t}>{t}</Badge>
          ))}
        </div>
      </div>

      <Card title="Where to apply" description="Offers link back to the site that published them.">
        <ul className="space-y-1">
          {job.sources.map((s) => (
            <li key={`${s.source}-${s.externalId}`}>
              <SourceLink url={s.url} name={nameOf(s.source)} />
            </li>
          ))}
        </ul>
      </Card>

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
