"use client";

import type { ReactNode } from "react";
import { TagInput } from "@/components/TagInput";
import { Button, Card, Input, TextArea } from "@/components/ui";
import type { HonestyFlag, TailoredContent } from "@/lib/resume/schema";
import type { Profile } from "@/schemas/profile";
import { WordDiff } from "./WordDiff";

type Mode = "compare" | "edit";

/** Two columns on wide screens (original | tailored), stacked on phones. */
function Row({ original, tailored }: { original: ReactNode; tailored: ReactNode }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div className="rounded-md bg-surface-2 p-3 text-sm text-fg">
        <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-faint md:hidden">Original</p>
        {original}
      </div>
      <div className="rounded-md border border-line p-3 text-sm">
        <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-faint md:hidden">Tailored</p>
        {tailored}
      </div>
    </div>
  );
}

function ColumnHeads() {
  return (
    <div className="hidden gap-3 md:grid md:grid-cols-2">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">Original (your profile)</p>
      <p className="text-xs font-medium uppercase tracking-wide text-muted">Tailored</p>
    </div>
  );
}

const flagged = (flags: HonestyFlag[], path: string) => flags.some((f) => !f.dismissed && f.path === path);

export function ResumeDiff({
  profile,
  content,
  flags,
  mode,
  rtl,
  onChange,
}: {
  profile: Profile;
  content: TailoredContent;
  flags: HonestyFlag[];
  mode: Mode;
  rtl: boolean;
  onChange: (next: TailoredContent) => void;
}) {
  const set = <K extends keyof TailoredContent>(key: K, value: TailoredContent[K]) => onChange({ ...content, [key]: value });
  const edit = mode === "edit";
  const dir = rtl ? "rtl" : "ltr";
  const flagClass = (path: string) => (flagged(flags, path) ? "ring-2 ring-warn/50 rounded" : "");

  const updateExp = (i: number, patch: Partial<TailoredContent["experience"][number]>) =>
    set("experience", content.experience.map((e, j) => (j === i ? { ...e, ...patch } : e)));

  return (
    <div className="space-y-6">
      <Card title="Headline and summary">
        <div className="space-y-3">
          <ColumnHeads />
          <Row
            original={<p className="font-medium">{profile.title || "—"}</p>}
            tailored={
              edit ? (
                <Input dir={dir} value={content.headline} onChange={(e) => set("headline", e.target.value)} />
              ) : (
                <p dir={dir} className={`font-medium ${flagClass("headline")}`}>
                  <WordDiff original={profile.title} tailored={content.headline} side="tailored" />
                </p>
              )
            }
          />
          <Row
            original={profile.summary ? <WordDiff original={profile.summary} tailored={content.summary} side="original" /> : <span className="text-faint">No summary in your profile</span>}
            tailored={
              edit ? (
                <TextArea dir={dir} rows={5} value={content.summary} onChange={(e) => set("summary", e.target.value)} />
              ) : (
                <p dir={dir} className={flagClass("summary")}>
                  <WordDiff original={profile.summary} tailored={content.summary} side="tailored" />
                </p>
              )
            }
          />
        </div>
      </Card>

      <Card title="Skills" description="Ordered by relevance to the posting. Skills not in your profile are flagged.">
        <Row
          original={
            <div className="flex flex-wrap gap-1.5">
              {[...profile.skills.hard, ...profile.skills.soft].map((s) => {
                const kept = content.skills.some((t) => t.toLowerCase() === s.toLowerCase());
                return (
                  <span key={s} className={`rounded px-2 py-0.5 text-xs ${kept ? "bg-chip" : "bg-surface-2 text-faint line-through"}`}>
                    {s}
                  </span>
                );
              })}
            </div>
          }
          tailored={
            edit ? (
              <TagInput ariaLabel="Add skill" value={content.skills} onChange={(v) => set("skills", v)} />
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {content.skills.map((s) => {
                  const bad = flags.some((f) => !f.dismissed && f.path === "skills" && f.text === s);
                  return (
                    <span key={s} className={`rounded px-2 py-0.5 text-xs ${bad ? "bg-warn-soft text-warn ring-1 ring-warn/50" : "bg-primary-soft text-primary-strong"}`}>
                      {s}
                    </span>
                  );
                })}
              </div>
            )
          }
        />
      </Card>

      <Card title="Experience" description="Employers, roles and dates always come from your profile. Bullets are reordered and reworded; each shows what it's based on.">
        <div className="space-y-6">
          {profile.experience.map((role, i) => {
            const t = content.experience[i];
            if (!t) return null;
            return (
              <section key={t.id} className={t.include ? "" : "opacity-60"}>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold">
                    {role.role} — {role.company}{" "}
                    <span className="font-normal text-muted">
                      {role.startDate} – {role.endDate}
                    </span>
                  </p>
                  {edit ? (
                    <label className="flex items-center gap-2 text-xs text-muted">
                      <input type="checkbox" checked={t.include} onChange={(e) => updateExp(i, { include: e.target.checked })} />
                      Include in resume
                    </label>
                  ) : (
                    !t.include && <span className="text-xs text-muted">Left out of this version</span>
                  )}
                </div>
                <Row
                  original={
                    <ul className="list-disc space-y-1 ps-4">
                      {role.achievements.map((a, j) => (
                        <li key={j}>
                          <span className="text-[10px] text-faint">#{j + 1} </span>
                          {a}
                        </li>
                      ))}
                    </ul>
                  }
                  tailored={
                    <ul className={edit ? "space-y-2" : "list-disc space-y-1 ps-4"} dir={dir}>
                      {t.bullets.map((b, j) => {
                        const sources = b.sourceIds.map((id) => Number(id.split(".b")[1]) + 1);
                        const sourceText = b.sourceIds
                          .map((id) => role.achievements[Number(id.split(".b")[1])])
                          .filter(Boolean)
                          .join(" ");
                        const path = `experience.${t.id}.${j}`;
                        return (
                          <li key={j} className={edit ? "" : flagClass(path)}>
                            {edit ? (
                              <div className="flex gap-2">
                                <TextArea
                                  dir={dir}
                                  rows={2}
                                  className="min-h-0"
                                  value={b.text}
                                  onChange={(e) =>
                                    updateExp(i, { bullets: t.bullets.map((x, k) => (k === j ? { ...x, text: e.target.value } : x)) })
                                  }
                                />
                                <Button
                                  variant="danger"
                                  aria-label="Remove bullet"
                                  className="self-start px-2"
                                  onClick={() => updateExp(i, { bullets: t.bullets.filter((_, k) => k !== j) })}
                                >
                                  ×
                                </Button>
                              </div>
                            ) : (
                              <WordDiff original={sourceText} tailored={b.text} side="tailored" />
                            )}
                            <span className="ms-1 text-[10px] text-faint">
                              {sources.length ? `from #${sources.join(", #")}` : "no source in your profile"}
                            </span>
                          </li>
                        );
                      })}
                      {edit && (
                        <li>
                          <Button
                            variant="ghost"
                            className="px-2 py-1 text-xs"
                            onClick={() => updateExp(i, { bullets: [...t.bullets, { text: "", sourceIds: [] }] })}
                          >
                            + Add bullet
                          </Button>
                        </li>
                      )}
                    </ul>
                  }
                />
              </section>
            );
          })}
        </div>
      </Card>

      {(content.projects.length > 0 || content.education.length > 0 || content.certifications.length > 0) && (
        <Card title="Projects, education and certifications">
          <div className="space-y-4 text-sm">
            {content.projects.map((p, i) => {
              const original = profile.projects[Number(p.id.slice(1))];
              if (!original) return null;
              return (
                <div key={p.id} className={p.include ? "" : "opacity-60"}>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <p className="font-medium">{original.name}</p>
                    {edit ? (
                      <label className="flex items-center gap-2 text-xs text-muted">
                        <input
                          type="checkbox"
                          checked={p.include}
                          onChange={(e) => set("projects", content.projects.map((x, k) => (k === i ? { ...x, include: e.target.checked } : x)))}
                        />
                        Include
                      </label>
                    ) : (
                      !p.include && <span className="text-xs text-muted">Left out</span>
                    )}
                  </div>
                  <Row
                    original={original.description}
                    tailored={
                      edit ? (
                        <TextArea
                          dir={dir}
                          rows={3}
                          value={p.description}
                          onChange={(e) => set("projects", content.projects.map((x, k) => (k === i ? { ...x, description: e.target.value } : x)))}
                        />
                      ) : (
                        <span dir={dir} className={flagClass(`projects.${p.id}`)}>
                          <WordDiff original={original.description} tailored={p.description} side="tailored" />
                        </span>
                      )
                    }
                  />
                </div>
              );
            })}
            {[
              ["education", content.education, (k: number) => {
                const e = profile.education[k];
                return e ? `${[e.degree, e.field].filter(Boolean).join(", ")} — ${e.institution}` : "";
              }] as const,
              ["certifications", content.certifications, (k: number) => profile.certifications[k]?.name ?? ""] as const,
            ].map(([key, items, label]) =>
              items.length ? (
                <ul key={key} className="space-y-1">
                  {items.map((item, k) => (
                    <li key={item.id} className="flex items-center justify-between gap-2">
                      <span className={item.include ? "" : "text-faint line-through"}>{label(k)}</span>
                      {edit && (
                        <label className="flex items-center gap-2 text-xs text-muted">
                          <input
                            type="checkbox"
                            checked={item.include}
                            onChange={(e) => set(key, items.map((x, m) => (m === k ? { ...x, include: e.target.checked } : x)))}
                          />
                          Include
                        </label>
                      )}
                    </li>
                  ))}
                </ul>
              ) : null,
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
