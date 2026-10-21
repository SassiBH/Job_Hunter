"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Alert, Button, Card, Field, Input, Select, Spinner, TextArea } from "@/components/ui";
import { apiFetch, jsonInit } from "@/lib/fetcher";
import { timeAgo } from "@/lib/format";
import type { JobDetail } from "@/lib/jobs/query";
import type { LetterJson } from "@/lib/letters";
import { LETTER_LANGUAGES, TONES, type LetterLanguage, type Tone } from "@/lib/letters/languages";

type Notice = { tone: "success" | "error" | "info"; text: string } | null;

export function LetterPage() {
  const { id: offerId } = useParams<{ id: string }>();
  const [job, setJob] = useState<JobDetail | null>(null);
  const [letters, setLetters] = useState<LetterJson[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState({ subject: "", body: "" });
  const [dirty, setDirty] = useState(false);
  const [tone, setTone] = useState<Tone>("formal");
  const [language, setLanguage] = useState<LetterLanguage>("auto");
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const selected = letters?.find((l) => l.id === selectedId) ?? null;

  const select = (letter: LetterJson | null) => {
    setSelectedId(letter?.id ?? null);
    setDraft({ subject: letter?.subject ?? "", body: letter?.body ?? "" });
    setDirty(false);
  };

  useEffect(() => {
    Promise.all([apiFetch<JobDetail>(`/api/jobs/${offerId}`), apiFetch<LetterJson[]>(`/api/jobs/${offerId}/letters`)])
      .then(([j, ls]) => {
        setJob(j);
        setLetters(ls);
        if (ls[0]) {
          setSelectedId(ls[0].id);
          setDraft({ subject: ls[0].subject, body: ls[0].body });
          setTone(ls[0].tone);
        }
      })
      .catch((e: Error) => setNotice({ tone: "error", text: e.message }));
  }, [offerId]);

  // Warn before leaving with unsaved edits.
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
      const letter = await apiFetch<LetterJson>(`/api/jobs/${offerId}/letters`, jsonInit("POST", { tone, language }));
      setLetters((ls) => [letter, ...(ls ?? [])]);
      select(letter);
      setNotice({ tone: "success", text: `Version ${letter.version} written in ${letter.languageName}. Review it and make it yours.` });
    } catch (e) {
      setNotice({ tone: "error", text: (e as Error).message });
    } finally {
      setGenerating(false);
    }
  };

  const save = async () => {
    if (!selected) return;
    setSaving(true);
    setNotice(null);
    try {
      const updated = await apiFetch<LetterJson>(`/api/letters/${selected.id}`, jsonInit("PUT", draft));
      setLetters((ls) => (ls ?? []).map((l) => (l.id === updated.id ? updated : l)));
      setDirty(false);
      setNotice({ tone: "success", text: "Saved." });
    } catch (e) {
      setNotice({ tone: "error", text: (e as Error).message });
    } finally {
      setSaving(false);
    }
  };

  if (!job || !letters) {
    return notice ? (
      <Alert tone="error">{notice.text}</Alert>
    ) : (
      <p className="flex items-center gap-2 text-sm text-slate-500">
        <Spinner /> Loading…
      </p>
    );
  }

  return (
    <div className="space-y-6 pb-24">
      <div>
        <Link href={`/jobs/${offerId}`} className="text-sm text-indigo-600 hover:underline">
          ← {job.title}
        </Link>
        <h1 className="mt-1 text-2xl font-semibold">Cover letter</h1>
        <p className="text-sm text-slate-500">
          {job.company} · {job.location}
        </p>
      </div>

      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}

      <Card
        title={letters.length ? "Write another version" : "Write a cover letter"}
        description="Claude uses only facts from your profile. Each generation is saved as a new version."
      >
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field label="Tone">
            <Select value={tone} onChange={(e) => setTone(e.target.value as Tone)}>
              {TONES.map((t) => (
                <option key={t} value={t}>
                  {t === "formal" ? "Formal" : "Modern"}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Language">
            <Select value={language} onChange={(e) => setLanguage(e.target.value as LetterLanguage)}>
              {LETTER_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </Select>
          </Field>
          <Button onClick={generate} disabled={generating || (dirty && !!selected)}>
            {generating && <Spinner />} {generating ? "Writing…" : letters.length ? "Generate new version" : "Generate"}
          </Button>
        </div>
        {generating && <p className="mt-3 text-sm text-slate-500">This usually takes 15–40 seconds.</p>}
        {dirty && selected && !generating && (
          <p className="mt-3 text-xs text-amber-700">Save or discard your edits before generating a new version.</p>
        )}
      </Card>

      {selected && (
        <Card
          title={`Version ${selected.version}`}
          description={`${selected.tone === "formal" ? "Formal" : "Modern"} · ${selected.languageName} · created ${timeAgo(selected.createdAt)}${selected.edited ? " · edited" : ""}`}
          actions={
            letters.length > 1 ? (
              <Select
                aria-label="Version"
                className="w-40"
                value={selected.id}
                disabled={dirty}
                onChange={(e) => select(letters.find((l) => l.id === e.target.value) ?? null)}
              >
                {letters.map((l) => (
                  <option key={l.id} value={l.id}>
                    Version {l.version} · {l.languageName}
                  </option>
                ))}
              </Select>
            ) : undefined
          }
        >
          {selected.warnings.length > 0 && (
            <div className="mb-4">
              <Alert tone="warning">
                <p className="font-medium">Check these before sending — they aren&apos;t in your profile or the posting:</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5">
                  {selected.warnings.map((w, i) => (
                    <li key={i}>{w.message}</li>
                  ))}
                </ul>
              </Alert>
            </div>
          )}

          <div className="space-y-3" dir={selected.rtl ? "rtl" : "ltr"}>
            <Field label="Subject">
              <Input
                value={draft.subject}
                onChange={(e) => {
                  setDraft({ ...draft, subject: e.target.value });
                  setDirty(true);
                }}
              />
            </Field>
            <Field label="Letter" hint="Leave a blank line between paragraphs. Your address and the date are added when exporting.">
              <TextArea
                rows={20}
                className="font-[inherit] leading-relaxed"
                value={draft.body}
                onChange={(e) => {
                  setDraft({ ...draft, body: e.target.value });
                  setDirty(true);
                }}
              />
            </Field>
          </div>
        </Card>
      )}

      {selected && (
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
              {dirty && <span className="text-xs text-slate-500">Save before exporting</span>}
              <ExportLink disabled={dirty} href={`/api/letters/${selected.id}/export?format=docx`}>
                Word (.docx)
              </ExportLink>
              {selected.rtl ? (
                <ExportLink disabled={dirty} href={`/letters/${selected.id}/print`} newTab>
                  PDF (print view)
                </ExportLink>
              ) : (
                <ExportLink disabled={dirty} href={`/api/letters/${selected.id}/export?format=pdf`}>
                  PDF
                </ExportLink>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ExportLink({
  href,
  disabled,
  newTab,
  children,
}: {
  href: string;
  disabled: boolean;
  newTab?: boolean;
  children: React.ReactNode;
}) {
  const className =
    "inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50";
  if (disabled) return <span className={`${className} cursor-not-allowed opacity-50`}>{children}</span>;
  return (
    <a href={href} className={className} {...(newTab ? { target: "_blank", rel: "noopener" } : {})}>
      {children}
    </a>
  );
}
