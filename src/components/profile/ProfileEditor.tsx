"use client";

import { TagInput } from "@/components/TagInput";
import { Button, Card, Field, Input, Select, TextArea } from "@/components/ui";
import {
  emptyCertification,
  emptyEducation,
  emptyExperience,
  emptyProject,
  LanguageLevel,
  type Profile,
} from "@/schemas/profile";
import { ListSection } from "./ListSection";

const lines = (xs: string[]) => xs.join("\n");
const toLines = (s: string) => s.split("\n");

export function ProfileEditor({
  profile,
  onChange,
}: {
  profile: Profile;
  onChange: (next: Profile) => void;
}) {
  const set = <K extends keyof Profile>(key: K, value: Profile[K]) =>
    onChange({ ...profile, [key]: value });
  const setContact = (key: keyof Profile["contact"], value: string) =>
    set("contact", { ...profile.contact, [key]: value });

  return (
    <div className="space-y-6">
      <Card title="Basics">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name">
            <Input value={profile.name} onChange={(e) => set("name", e.target.value)} />
          </Field>
          <Field label="Professional title">
            <Input value={profile.title} onChange={(e) => set("title", e.target.value)} />
          </Field>
          <Field label="Summary" className="sm:col-span-2">
            <TextArea rows={4} value={profile.summary} onChange={(e) => set("summary", e.target.value)} />
          </Field>
        </div>
      </Card>

      <Card title="Contact">
        <div className="grid gap-4 sm:grid-cols-2">
          {(
            [
              ["email", "Email"],
              ["phone", "Phone"],
              ["location", "Location"],
              ["linkedin", "LinkedIn"],
              ["website", "Website"],
              ["github", "GitHub"],
            ] as const
          ).map(([key, label]) => (
            <Field key={key} label={label}>
              <Input value={profile.contact[key]} onChange={(e) => setContact(key, e.target.value)} />
            </Field>
          ))}
        </div>
      </Card>

      <Card title="Skills" description="Press Enter or comma to add a skill.">
        <div className="space-y-4">
          <Field label="Hard skills">
            <TagInput
              ariaLabel="Add hard skill"
              value={profile.skills.hard}
              onChange={(hard) => set("skills", { ...profile.skills, hard })}
              placeholder="TypeScript, SQL, Figma…"
            />
          </Field>
          <Field label="Soft skills">
            <TagInput
              ariaLabel="Add soft skill"
              value={profile.skills.soft}
              onChange={(soft) => set("skills", { ...profile.skills, soft })}
              placeholder="Communication, mentoring…"
            />
          </Field>
        </div>
      </Card>

      <Card
        title="Languages"
        actions={
          <Button
            variant="secondary"
            onClick={() => set("languages", [...profile.languages, { language: "", level: "intermediate" }])}
          >
            + Add
          </Button>
        }
      >
        {profile.languages.length === 0 && <p className="text-sm text-faint">No languages yet.</p>}
        <ul className="space-y-2">
          {profile.languages.map((lang, i) => (
            <li key={i} className="flex gap-2">
              <Input
                aria-label="Language"
                placeholder="Language"
                className="min-w-0 flex-1"
                value={lang.language}
                onChange={(e) =>
                  set(
                    "languages",
                    profile.languages.map((l, j) => (j === i ? { ...l, language: e.target.value } : l)),
                  )
                }
              />
              <Select
                aria-label="Level"
                className="w-40 shrink-0"
                value={lang.level}
                onChange={(e) =>
                  set(
                    "languages",
                    profile.languages.map((l, j) =>
                      j === i ? { ...l, level: LanguageLevel.parse(e.target.value) } : l,
                    ),
                  )
                }
              >
                {LanguageLevel.options.map((level) => (
                  <option key={level} value={level}>
                    {level}
                  </option>
                ))}
              </Select>
              <Button
                variant="danger"
                aria-label="Remove language"
                onClick={() => set("languages", profile.languages.filter((_, j) => j !== i))}
              >
                ×
              </Button>
            </li>
          ))}
        </ul>
      </Card>

      <ListSection
        title="Work experience"
        description="Most recent first. One achievement per line."
        items={profile.experience}
        onChange={(experience) => set("experience", experience)}
        create={emptyExperience}
        itemLabel={(e) => [e.role, e.company].filter(Boolean).join(" · ")}
        renderItem={(e, update) => (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Role">
              <Input value={e.role} onChange={(ev) => update({ role: ev.target.value })} />
            </Field>
            <Field label="Company">
              <Input value={e.company} onChange={(ev) => update({ company: ev.target.value })} />
            </Field>
            <Field label="Location">
              <Input value={e.location} onChange={(ev) => update({ location: ev.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Start">
                <Input placeholder="YYYY-MM" value={e.startDate} onChange={(ev) => update({ startDate: ev.target.value })} />
              </Field>
              <Field label="End">
                <Input placeholder="Present" value={e.endDate} onChange={(ev) => update({ endDate: ev.target.value })} />
              </Field>
            </div>
            <Field label="Achievements" className="sm:col-span-2">
              <TextArea
                rows={Math.max(3, e.achievements.length + 1)}
                value={lines(e.achievements)}
                onChange={(ev) => update({ achievements: toLines(ev.target.value) })}
              />
            </Field>
          </div>
        )}
      />

      <ListSection
        title="Education"
        items={profile.education}
        onChange={(education) => set("education", education)}
        create={emptyEducation}
        itemLabel={(e) => [e.degree, e.institution].filter(Boolean).join(" · ")}
        renderItem={(e, update) => (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Degree">
              <Input value={e.degree} onChange={(ev) => update({ degree: ev.target.value })} />
            </Field>
            <Field label="Field of study">
              <Input value={e.field} onChange={(ev) => update({ field: ev.target.value })} />
            </Field>
            <Field label="Institution">
              <Input value={e.institution} onChange={(ev) => update({ institution: ev.target.value })} />
            </Field>
            <Field label="Location">
              <Input value={e.location} onChange={(ev) => update({ location: ev.target.value })} />
            </Field>
            <Field label="Start">
              <Input value={e.startDate} onChange={(ev) => update({ startDate: ev.target.value })} />
            </Field>
            <Field label="End">
              <Input value={e.endDate} onChange={(ev) => update({ endDate: ev.target.value })} />
            </Field>
            <Field label="Details" className="sm:col-span-2">
              <TextArea rows={2} value={e.details} onChange={(ev) => update({ details: ev.target.value })} />
            </Field>
          </div>
        )}
      />

      <ListSection
        title="Certifications"
        items={profile.certifications}
        onChange={(certifications) => set("certifications", certifications)}
        create={emptyCertification}
        itemLabel={(c) => c.name}
        renderItem={(c, update) => (
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Name">
              <Input value={c.name} onChange={(ev) => update({ name: ev.target.value })} />
            </Field>
            <Field label="Issuer">
              <Input value={c.issuer} onChange={(ev) => update({ issuer: ev.target.value })} />
            </Field>
            <Field label="Date">
              <Input value={c.date} onChange={(ev) => update({ date: ev.target.value })} />
            </Field>
          </div>
        )}
      />

      <ListSection
        title="Projects"
        items={profile.projects}
        onChange={(projects) => set("projects", projects)}
        create={emptyProject}
        itemLabel={(p) => p.name}
        renderItem={(p, update) => (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name">
              <Input value={p.name} onChange={(ev) => update({ name: ev.target.value })} />
            </Field>
            <Field label="Link">
              <Input value={p.link} onChange={(ev) => update({ link: ev.target.value })} />
            </Field>
            <Field label="Description" className="sm:col-span-2">
              <TextArea rows={2} value={p.description} onChange={(ev) => update({ description: ev.target.value })} />
            </Field>
            <Field label="Technologies" className="sm:col-span-2">
              <TagInput
                ariaLabel="Add technology"
                value={p.technologies}
                onChange={(technologies) => update({ technologies })}
              />
            </Field>
          </div>
        )}
      />
    </div>
  );
}
