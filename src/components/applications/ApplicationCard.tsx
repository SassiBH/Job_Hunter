"use client";

import Link from "next/link";
import { useState } from "react";
import { scoreTone } from "@/components/jobs/MatchBits";
import { Button, Select, TextArea } from "@/components/ui";
import type { ApplicationJson } from "@/lib/applications";
import { STATUS_LABELS, STATUSES, type Status } from "@/lib/applications/status";
import { apiFetch, jsonInit } from "@/lib/fetcher";
import { timeAgo } from "@/lib/format";
import type { LetterJson } from "@/lib/letters";
import type { ResumeJson } from "@/lib/resume";

export const STATUS_TONES: Record<Status, string> = {
  saved: "bg-surface-2 text-fg",
  applied: "bg-info-soft text-info",
  interview: "bg-violet-soft text-violet",
  offer: "bg-success-soft text-success",
  rejected: "bg-danger-soft text-danger",
};

const docLink = "text-xs font-medium text-primary hover:underline";

/** Attached cover letter / resume, with a picker to change the version. */
function Documents({ app, onChange }: { app: ApplicationJson; onChange: (a: ApplicationJson) => void }) {
  const [editing, setEditing] = useState(false);
  const [letters, setLetters] = useState<LetterJson[] | null>(null);
  const [resumes, setResumes] = useState<ResumeJson[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const open = async () => {
    setEditing(true);
    try {
      const [ls, rs] = await Promise.all([
        apiFetch<LetterJson[]>(`/api/jobs/${app.offer.id}/letters`),
        apiFetch<ResumeJson[]>(`/api/jobs/${app.offer.id}/resumes`),
      ]);
      setLetters(ls);
      setResumes(rs);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const attach = async (patch: { coverLetterId?: string | null; resumeId?: string | null }) => {
    try {
      onChange(await apiFetch<ApplicationJson>(`/api/applications/${app.id}`, jsonInit("PATCH", patch)));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="space-y-1 text-xs text-muted">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span>
          Cover letter:{" "}
          {app.coverLetter ? (
            <>
              v{app.coverLetter.version} ·{" "}
              <a className={docLink} href={`/api/letters/${app.coverLetter.id}/export?format=docx`}>
                .docx
              </a>
            </>
          ) : (
            <Link className={docLink} href={`/jobs/${app.offer.id}/letter`}>
              write one
            </Link>
          )}
        </span>
        <span>
          Resume:{" "}
          {app.resume ? (
            app.resume.unresolvedFlags ? (
              <Link className="text-xs text-warn hover:underline" href={`/jobs/${app.offer.id}/resume`}>
                v{app.resume.version} · {app.resume.unresolvedFlags} flag(s) to review
              </Link>
            ) : (
              <>
                v{app.resume.version} ·{" "}
                <a className={docLink} href={`/api/resumes/${app.resume.id}/export?format=docx`}>
                  .docx
                </a>
              </>
            )
          ) : (
            <Link className={docLink} href={`/jobs/${app.offer.id}/resume`}>
              tailor one
            </Link>
          )}
        </span>
        {!editing && (
          <button type="button" className="text-xs text-muted hover:underline" onClick={open}>
            change versions
          </button>
        )}
      </div>
      {editing && (
        <div className="flex flex-wrap gap-2">
          <Select
            aria-label="Attached cover letter"
            className="w-auto py-1 text-xs"
            value={app.coverLetter?.id ?? ""}
            onChange={(e) => attach({ coverLetterId: e.target.value || null })}
          >
            <option value="">No cover letter</option>
            {letters?.map((l) => (
              <option key={l.id} value={l.id}>
                Letter v{l.version} · {l.languageName}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Attached resume"
            className="w-auto py-1 text-xs"
            value={app.resume?.id ?? ""}
            onChange={(e) => attach({ resumeId: e.target.value || null })}
          >
            <option value="">No tailored resume</option>
            {resumes?.map((r) => (
              <option key={r.id} value={r.id}>
                Resume v{r.version} · {r.languageName}
              </option>
            ))}
          </Select>
          <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => setEditing(false)}>
            Done
          </Button>
        </div>
      )}
      {error && <p className="text-danger">{error}</p>}
    </div>
  );
}

export function ApplicationCard({
  app,
  onChange,
  onRemove,
}: {
  app: ApplicationJson;
  onChange: (a: ApplicationJson) => void;
  onRemove: (id: string) => void;
}) {
  const [notes, setNotes] = useState(app.notes);
  const [noteState, setNoteState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const patch = async (body: object) => {
    setError(null);
    try {
      const updated = await apiFetch<ApplicationJson>(`/api/applications/${app.id}`, jsonInit("PATCH", body));
      onChange(updated);
      return updated;
    } catch (e) {
      setError((e as Error).message);
      return null;
    }
  };

  const saveNotes = async () => {
    if (notes === app.notes) return;
    setNoteState("saving");
    setNoteState((await patch({ notes })) ? "saved" : "error");
  };

  const remove = async () => {
    try {
      await apiFetch(`/api/applications/${app.id}`, { method: "DELETE" });
      onRemove(app.id);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const o = app.offer;
  return (
    <li className="animate-rise rounded-xl border border-line bg-surface p-4 shadow-card transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-pop motion-reduce:hover:translate-y-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/jobs/${o.id}`} className="font-semibold text-fg hover:text-primary-hover">
            {o.title}
          </Link>
          <p className="text-sm text-muted">
            {o.company} · {o.location}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {o.matchScore != null && (
            <span title="AI match score" className={`rounded-md px-2 py-1 text-sm font-semibold tabular-nums ${scoreTone(o.matchScore)}`}>
              {o.matchScore}
            </span>
          )}
          <Select
            aria-label="Status"
            className={`w-auto py-1 text-sm font-medium ${STATUS_TONES[app.status]}`}
            value={app.status}
            onChange={(e) => patch({ status: e.target.value })}
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <p className="mt-2 text-xs text-muted">
        {app.history.map((h, i) => (
          <span key={i}>
            {i > 0 && " → "}
            {STATUS_LABELS[h.status]} <span className="text-faint">{new Date(h.at).toLocaleDateString()}</span>
          </span>
        ))}
        {app.appliedAt && <span className="text-faint"> · applied {timeAgo(app.appliedAt)}</span>}
      </p>

      <div className="mt-3">
        <Documents app={app} onChange={onChange} />
      </div>

      <div className="mt-3">
        <TextArea
          aria-label="Notes"
          rows={2}
          className="min-h-0 text-sm"
          placeholder="Notes: contact person, interview dates, salary discussed…"
          value={notes}
          onChange={(e) => {
            setNotes(e.target.value);
            setNoteState("idle");
          }}
          onBlur={saveNotes}
        />
        <div className="mt-1 flex items-center justify-between text-xs text-faint">
          <span>{noteState === "saving" ? "Saving…" : noteState === "saved" ? "Notes saved" : noteState === "error" ? "" : "Saved when you click away"}</span>
          {confirmRemove ? (
            <span className="flex items-center gap-2">
              <span className="text-muted">Stop tracking? Documents are kept.</span>
              <Button variant="danger" className="px-2 py-0.5 text-xs" onClick={remove}>
                Remove
              </Button>
              <Button variant="ghost" className="px-2 py-0.5 text-xs" onClick={() => setConfirmRemove(false)}>
                Cancel
              </Button>
            </span>
          ) : (
            <button type="button" className="hover:text-danger" onClick={() => setConfirmRemove(true)}>
              Remove from tracker
            </button>
          )}
        </div>
      </div>
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
    </li>
  );
}
