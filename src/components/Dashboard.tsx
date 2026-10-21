"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Alert, Card, Spinner } from "@/components/ui";
import type { configStatus } from "@/lib/env";
import { apiFetch } from "@/lib/fetcher";
import type { StoredProfile } from "@/lib/profile";

type Status = ReturnType<typeof configStatus>;

function Dot({ ok }: { ok: boolean }) {
  return <span className={`inline-block size-2 rounded-full ${ok ? "bg-emerald-500" : "bg-slate-300"}`} />;
}

export function Dashboard() {
  const [status, setStatus] = useState<Status | null>(null);
  const [profile, setProfile] = useState<StoredProfile | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([apiFetch<Status>("/api/status"), apiFetch<StoredProfile | null>("/api/profile")])
      .then(([s, p]) => {
        setStatus(s);
        setProfile(p);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <Alert tone="error">{error}</Alert>;
  if (!status || profile === undefined) {
    return (
      <p className="flex items-center gap-2 text-sm text-slate-500">
        <Spinner /> Loading…
      </p>
    );
  }

  const hasProfile = Boolean(profile?.profile.name || profile?.profile.experience.length);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Dashboard</h1>

      {!status.anthropic && (
        <Alert tone="warning">
          <strong>ANTHROPIC_API_KEY is not set.</strong> Copy <code>.env.example</code> to{" "}
          <code>.env.local</code>, add your key, and restart <code>npm run dev</code>. Without it, resumes are
          parsed but not converted into a profile.
        </Alert>
      )}

      <Card title="Your profile">
        {hasProfile && profile ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-medium">{profile.profile.name || "Unnamed"}</p>
              <p className="text-sm text-slate-500">
                {profile.profile.title} · {profile.profile.experience.length} roles ·{" "}
                {profile.profile.skills.hard.length} skills
              </p>
            </div>
            <Link href="/profile" className="text-sm font-medium text-indigo-600 hover:underline">
              Edit profile →
            </Link>
          </div>
        ) : (
          <p className="text-sm text-slate-600">
            No profile yet.{" "}
            <Link href="/profile" className="font-medium text-indigo-600 hover:underline">
              Upload your resume
            </Link>{" "}
            to get started.
          </p>
        )}
      </Card>

      <Card title="Configuration" description="Keys are read from .env.local. Optional sources are skipped when their key is missing.">
        <ul className="space-y-2 text-sm">
          <li className="flex items-center gap-2">
            <Dot ok={status.anthropic} /> Claude API · model <code className="text-xs">{status.model}</code>
          </li>
          {Object.entries(status.sources).map(([name, ok]) => (
            <li key={name} className="flex items-center gap-2">
              <Dot ok={ok} /> <span className="capitalize">{name}</span>
              <span className="text-slate-400">{ok ? "configured" : "no key (optional)"}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
