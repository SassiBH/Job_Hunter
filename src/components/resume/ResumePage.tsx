"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Alert, Button, Card, Field, Select, Spinner } from "@/components/ui";
import { apiFetch, jsonInit } from "@/lib/fetcher";
import { timeAgo } from "@/lib/format";
import type { JobDetail } from "@/lib/jobs/query";
import { LETTER_LANGUAGES, type LetterLanguage } from "@/lib/letters/languages";
import type { ResumeJson } from "@/lib/resume";
import type { HonestyFlag, TailoredContent } from "@/lib/resume/schema";
import { FlagsPanel } from "./FlagsPanel";
import { ResumeDiff } from "./ResumeDiff";

type Notice = { tone: "success" | "error" | "warning"; text: string } | null;

export function ResumePage() {
  const { id: offerId } = useParams<{ id: string }>();
  const [job, setJob] = useState<JobDetail | null>(null);
  const [resumes, setResumes] = useState<ResumeJson[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<TailoredContent | null>(null);
  const [dirty, setDirty] = useState(false);
  const [mode, setMode] = useState<"compare" | "edit">("compare");
  const [language, setLanguage] = useState<LetterLanguage>("auto");
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const selected = resumes?.find((r) => r.id === selectedId) ?? null;

  const select = (r: ResumeJson | null) => {
    setSelectedId(r?.id ?? null);
    setDraft(r?.content ?? null);
    setDirty(false);
  };

  const replace = (updated: ResumeJson) => {
    setResumes((rs) => (rs ?? []).map((r) => (r.id === updated.id ? updated : r)));
  };

  useEffect(() => {
    Promise.all([apiFetch<JobDetail>(`/api/jobs/${offerId}`), apiFetch<ResumeJson[]>(`/api/jobs/${offerId}/resumes`)])
      .then(([j, rs]) => {
        setJob(j);
        setResumes(rs);
        if (rs[0]) {
          setSelectedId(rs[0].id);
          setDraft(rs[0].content);
        }
      })
      .catch((e: Error) => setNotice({ tone: "error", text: e.message }));
  }, [offerId]);

  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const generate = async () => {
    setGenerating(true);
    setNotice(null);
    try {
      const r = await apiFetch<ResumeJson>(`/api/jobs/${offerId}/resumes`, jsonInit("POST", { language }));
      setResumes((rs) => [r, ...(rs ?? [])]);
      select(r);
      setMode("compare");
      setNotice(
        r.unresolved
          ? { tone: "warning", text: `Version ${r.version} is ready. Review the ${r.unresolved} honesty flag${r.unresolved === 1 ? "" : "s"} below before exporting.` }
          : { tone: "success", text: `Version ${r.version} is ready. Everything is backed by your profile.` },
      );
    } catch (e) {
      setNotice({ tone: "error", text: (e as Error).message });
    } finally {
      setGenerating(false);
    }
  };

  const save = async () => {
    if (!selected || !draft) return;
    setSaving(true);
    setNotice(null);
    try {
      const r = await apiFetch<ResumeJson>(`/api/resumes/${selected.id}`, jsonInit("PUT", draft));
      replace(r);
      setDraft(r.content);
      setDirty(false);
      setNotice({ tone: "success", text: r.unresolved ? `Saved. ${r.unresolved} flag${r.unresolved === 1 ? "" : "s"} still to review.` : "Saved." });
    } catch (e) {
      setNotice({ tone: "error", text: (e as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const toggleFlag = async (flag: HonestyFlag, dismissed: boolean) => {
    if (!selected) return;
    try {
      replace(await apiFetch<ResumeJson>(`/api/resumes/${selected.id}/flags`, jsonInit("POST", { flagId: flag.id, dismissed })));
    } catch (e) {
      setNotice({ tone: "error", text: (e as Error).message });
    }
  };

  if (!job || !resumes) {
    return notice ? (
      <Alert tone="error">{notice.text}</Alert>
    ) : (
      <p className="flex items-center gap-2 text-sm text-slate-500">
        <Spinner /> Loading…
      </p>
    );
  }

  const exportBlocked = dirty ? "Save before exporting" : selected?.unresolved ? `Resolve ${selected.unresolved} flag${selected.unresolved === 1 ? "" : "s"} to export` : null;

  return (
    <div className="space-y-6 pb-24">
      <div>
        <Link href={`/jobs/${offerId}`} className="text-sm text-indigo-600 hover:underline">
          ← {job.title}
        </Link>
        <h1 className="mt-1 text-2xl font-semibold">Tailored resume</h1>
        <p className="text-sm text-slate-500">
          {job.company} · {job.location}
        </p>
      </div>

      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}

      <Card
        title={resumes.length ? "Tailor another version" : "Tailor your resume to this job"}
        description="Claude reorders and rewords your experience for this posting. It can't add employers, dates or degrees; anything else it adds is flagged."
      >
        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field label="Language">
            <Select value={language} onChange={(e) => setLanguage(e.target.value as LetterLanguage)}>
              {LETTER_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </Select>
          </Field>
          <Button onClick={generate} disabled={generating || dirty}>
            {generating && <Spinner />} {generating ? "Tailoring…" : resumes.length ? "Generate new version" : "Tailor resume"}
          </Button>
        </div>
        {generating && <p className="mt-3 text-sm text-slate-500">Tailoring and a separate honesty review: usually 30–90 seconds.</p>}
      </Card>

      {selected && draft && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium">
                Version {selected.version} · {selected.languageName}
                {selected.edited ? " · edited" : ""}
              </p>
              <p className="text-xs text-slate-500">Created {timeAgo(selected.createdAt)}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {resumes.length > 1 && (
                <Select
                  aria-label="Version"
                  className="w-44"
                  value={selected.id}
                  disabled={dirty}
                  onChange={(e) => select(resumes.find((r) => r.id === e.target.value) ?? null)}
                >
                  {resumes.map((r) => (
                    <option key={r.id} value={r.id}>
                      Version {r.version} · {r.languageName}
                    </option>
                  ))}
                </Select>
              )}
              <div className="inline-flex rounded-md border border-slate-300 p-0.5" role="tablist">
                {(["compare", "edit"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={mode === m}
                    onClick={() => setMode(m)}
                    className={`rounded px-3 py-1 text-sm ${mode === m ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}
                  >
                    {m === "compare" ? "Compare" : "Edit"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {selected.profileChanged && (
            <Alert tone="warning">
              Your profile changed after this version was tailored. It still uses the profile as it was then; generate a new version to use your current profile.
            </Alert>
          )}

          <FlagsPanel flags={selected.flags} profile={selected.sourceProfile} disabled={dirty} onToggle={toggleFlag} />
          {dirty && <p className="-mt-4 text-xs text-amber-700">Save your edits to update the honesty check.</p>}

          <ResumeDiff
            profile={selected.sourceProfile}
            content={draft}
            flags={selected.flags}
            mode={mode}
            rtl={selected.rtl}
            onChange={(next) => {
              setDraft(next);
              setDirty(true);
            }}
          />

          <div className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white/95 backdrop-blur">
            <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 px-4 py-3">
              <div className="flex gap-2">
                <Button onClick={save} disabled={!dirty || saving}>
                  {saving && <Spinner />} Save
                </Button>
                {dirty && (
                  <Button variant="ghost" onClick={() => select(selected)}>
                    Discard edits
                  </Button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {exportBlocked && <span className="text-xs text-slate-500">{exportBlocked}</span>}
                <ExportLink disabled={!!exportBlocked} href={`/api/resumes/${selected.id}/export?format=docx`}>
                  Word (.docx)
                </ExportLink>
                <ExportLink
                  disabled={!!exportBlocked}
                  href={selected.rtl ? `/resumes/${selected.id}/print` : `/api/resumes/${selected.id}/export?format=pdf`}
                  newTab={selected.rtl}
                >
                  {selected.rtl ? "PDF (print view)" : "PDF"}
                </ExportLink>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function ExportLink({ href, disabled, newTab, children }: { href: string; disabled: boolean; newTab?: boolean; children: React.ReactNode }) {
  const className =
    "inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50";
  if (disabled) return <span className={`${className} cursor-not-allowed opacity-50`}>{children}</span>;
  return (
    <a href={href} className={className} {...(newTab ? { target: "_blank", rel: "noopener" } : {})}>
      {children}
    </a>
  );
}
