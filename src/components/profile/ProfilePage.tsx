"use client";

import { UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { Alert, Button, Card, PageHeader, Spinner } from "@/components/ui";
import { apiFetch, jsonInit } from "@/lib/fetcher";
import type { StoredProfile } from "@/lib/profile";
import { defaultPreferences, type Preferences } from "@/schemas/preferences";
import { emptyProfile, type Profile } from "@/schemas/profile";
import { PreferencesEditor } from "./PreferencesEditor";
import { ProfileEditor } from "./ProfileEditor";
import { ResumeUpload } from "./ResumeUpload";

type Notice = { tone: "success" | "warning" | "error"; text: string } | null;

export function ProfilePage() {
  const [loading, setLoading] = useState(true);
  const [stored, setStored] = useState<StoredProfile | null>(null);
  const [profile, setProfile] = useState<Profile>(emptyProfile());
  const [prefs, setPrefs] = useState<Preferences>(defaultPreferences());
  const [dirty, setDirty] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);

  useEffect(() => {
    Promise.all([
      apiFetch<StoredProfile | null>("/api/profile"),
      apiFetch<Preferences>("/api/preferences"),
    ])
      .then(([p, pr]) => {
        setStored(p);
        if (p) setProfile(p.profile);
        setPrefs(pr);
      })
      .catch((e: Error) => setNotice({ tone: "error", text: e.message }))
      .finally(() => setLoading(false));
  }, []);

  // Warn before leaving with unsaved edits.
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const edit = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setDirty(true);
  };

  const requestUpload = (file: File) => {
    // Re-uploading replaces the profile; ask first if there is anything to lose.
    if (stored || dirty) setPendingFile(file);
    else void upload(file);
  };

  const upload = async (file: File) => {
    setPendingFile(null);
    setUploading(true);
    setNotice(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const result = await apiFetch<StoredProfile & { warning?: string }>("/api/resume/upload", {
        method: "POST",
        body: form,
      });
      setStored(result);
      setProfile(result.profile);
      setDirty(false);
      setNotice(
        result.warning
          ? { tone: "warning", text: result.warning }
          : { tone: "success", text: "Profile extracted. Review every section, fix mistakes, then save." },
      );
    } catch (e) {
      setNotice({ tone: "error", text: (e as Error).message });
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    setSaving(true);
    setNotice(null);
    try {
      const [p, pr] = await Promise.all([
        apiFetch<StoredProfile>("/api/profile", jsonInit("PUT", profile)),
        apiFetch<Preferences>("/api/preferences", jsonInit("PUT", prefs)),
      ]);
      setStored(p);
      setProfile(p.profile);
      setPrefs(pr);
      setDirty(false);
      setNotice({ tone: "success", text: "Saved." });
    } catch (e) {
      setNotice({ tone: "error", text: (e as Error).message });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted">
        <Spinner /> Loading profile…
      </p>
    );
  }

  return (
    <div className="space-y-6 pb-24">
      <div>
        <PageHeader icon={UserRound} title="Profile" />
        <p className="mt-1 text-sm text-muted">
          Everything generated later (scores, cover letters, tailored resumes) is based on this profile, so make
          sure it is accurate.
        </p>
      </div>

      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}

      <ResumeUpload currentFileName={stored?.resumeFileName ?? null} busy={uploading} onUpload={requestUpload} />

      {pendingFile && (
        <Alert tone="warning">
          <p>
            Uploading <strong>{pendingFile.name}</strong> replaces the current profile
            {dirty ? ", including your unsaved edits" : ""}. Continue?
          </p>
          <div className="mt-2 flex gap-2">
            <Button onClick={() => upload(pendingFile)}>Replace profile</Button>
            <Button variant="secondary" onClick={() => setPendingFile(null)}>
              Cancel
            </Button>
          </div>
        </Alert>
      )}

      {stored?.rawResumeText && (
        <Card>
          <details>
            <summary className="cursor-pointer text-sm font-medium text-fg">
              Show text extracted from the resume
            </summary>
            <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap rounded bg-surface-2 p-3 text-xs text-fg">
              {stored.rawResumeText}
            </pre>
          </details>
        </Card>
      )}

      <PreferencesEditor prefs={prefs} onChange={edit(setPrefs)} />
      <ProfileEditor profile={profile} onChange={edit(setProfile)} />

      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface/90 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
          <span className="text-sm text-muted">
            {dirty ? "Unsaved changes" : stored ? `Saved ${new Date(stored.updatedAt).toLocaleString()}` : "Not saved yet"}
          </span>
          <Button onClick={save} disabled={saving || uploading || !dirty}>
            {saving && <Spinner />} Save profile
          </Button>
        </div>
      </div>
    </div>
  );
}
