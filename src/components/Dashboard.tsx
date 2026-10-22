"use client";

import { LayoutDashboard } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ScorePill } from "@/components/jobs/MatchBits";
import { Alert, Card, PageHeader, PageSkeleton } from "@/components/ui";
import { STATUS_LABELS, STATUSES, type Status as AppStatus } from "@/lib/applications/status";
import type { JobListResult } from "@/lib/jobs/query";
import type { configStatus } from "@/lib/env";
import { apiFetch } from "@/lib/fetcher";
import type { StoredProfile } from "@/lib/profile";

type Status = ReturnType<typeof configStatus>;

const PROVIDER_NAMES: Record<Status["provider"], string> = {
  anthropic: "Claude (Anthropic)",
  gemini: "Gemini free tier",
  ollama: "Ollama (local)",
};

function Dot({ ok }: { ok: boolean }) {
  return <span className={`inline-block size-2 rounded-full ${ok ? "bg-success" : "bg-line-strong"}`} />;
}

export function Dashboard() {
  const [status, setStatus] = useState<Status | null>(null);
  const [profile, setProfile] = useState<StoredProfile | null | undefined>(undefined);
  const [counts, setCounts] = useState<Record<AppStatus, number> | null>(null);
  const [top, setTop] = useState<JobListResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiFetch<Status>("/api/status"),
      apiFetch<StoredProfile | null>("/api/profile"),
      apiFetch<{ counts: Record<AppStatus, number> }>("/api/applications"),
      apiFetch<JobListResult>("/api/jobs?sort=match&pageSize=5&hideIneligible=1"),
    ])
      .then(([s, p, a, j]) => {
        setStatus(s);
        setProfile(p);
        setCounts(a.counts);
        setTop(j);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <Alert tone="error">{error}</Alert>;
  if (!status || profile === undefined) {
    return (
      <PageSkeleton />
    );
  }

  const hasProfile = Boolean(profile?.profile.name || profile?.profile.experience.length);

  return (
    <div className="space-y-6">
      <PageHeader icon={LayoutDashboard} title="Dashboard" description="Your job search at a glance." />

      {!status.aiReady && (
        <Alert tone="warning">
          <strong>No AI is set up for your account.</strong>{" "}
          <Link href="/settings" className="font-medium underline">
            Add your free Gemini key in Settings
          </Link>{" "}
          to read your resume, score jobs and write letters. Without AI, search, classification, keyword ranking and
          the tracker still work.
        </Alert>
      )}

      <Card title="Your profile">
        {hasProfile && profile ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-medium">{profile.profile.name || "Unnamed"}</p>
              <p className="text-sm text-muted">
                {profile.profile.title && `${profile.profile.title} · `}
                {profile.profile.experience.length} roles ·{" "}
                {profile.profile.skills.hard.length} skills
              </p>
            </div>
            <Link href="/profile" className="text-sm font-medium text-primary hover:underline">
              Edit profile →
            </Link>
          </div>
        ) : (
          <p className="text-sm text-muted">
            No profile yet.{" "}
            <Link href="/profile" className="font-medium text-primary hover:underline">
              Upload your resume
            </Link>{" "}
            to get started.
          </p>
        )}
      </Card>

      {counts && (
        <Card
          title="Applications"
          actions={
            <Link href="/applications" className="text-sm font-medium text-primary hover:underline">
              Open tracker →
            </Link>
          }
        >
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {STATUSES.map((s) => (
              <div key={s} className="rounded-lg border border-line bg-surface-2 p-3 text-center transition-colors hover:border-primary">
                <p className="text-xl font-semibold tabular-nums">{counts[s]}</p>
                <p className="text-xs text-muted">{STATUS_LABELS[s]}</p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {top && (
        <Card
          title="Best matches"
          actions={
            <Link href="/jobs" className="text-sm font-medium text-primary hover:underline">
              All jobs →
            </Link>
          }
        >
          {top.items.length === 0 ? (
            <p className="text-sm text-muted">
              No offers yet.{" "}
              <Link href="/jobs" className="font-medium text-primary hover:underline">
                Run a search
              </Link>
              .
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {top.items.map((j) => (
                <li key={j.id} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <Link href={`/jobs/${j.id}`} className="block truncate text-sm font-medium hover:text-primary-hover">
                      {j.title}
                    </Link>
                    <p className="truncate text-xs text-muted">
                      {j.company} · {j.location}
                    </p>
                  </div>
                  <ScorePill match={j.match} prefilterScore={j.prefilterScore} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <Card title="Configuration" description="Keys are read from .env.local. Optional sources are skipped when their key is missing.">
        <ul className="space-y-2 text-sm">
          <li className="flex items-center gap-2">
            <Dot ok={status.aiReady} /> AI: {PROVIDER_NAMES[status.provider]} · model <code className="text-xs">{status.model}</code>
            {status.provider === "ollama" && <span className="text-faint">(must be running)</span>}
          </li>
          {Object.entries(status.sources).map(([name, ok]) => (
            <li key={name} className="flex items-center gap-2">
              <Dot ok={ok} /> <span className="capitalize">{name}</span>
              <span className="text-faint">{ok ? "configured" : "no key (optional)"}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
