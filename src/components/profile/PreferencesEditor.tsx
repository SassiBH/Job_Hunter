"use client";

import { TagInput } from "@/components/TagInput";
import { Card, Field, Input, Select } from "@/components/ui";
import { Seniority, type Preferences } from "@/schemas/preferences";

export function PreferencesEditor({
  prefs,
  onChange,
}: {
  prefs: Preferences;
  onChange: (next: Preferences) => void;
}) {
  const set = <K extends keyof Preferences>(key: K, value: Preferences[K]) =>
    onChange({ ...prefs, [key]: value });

  return (
    <Card title="Search preferences" description="Used to find and classify offers from phase 2 on.">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Target job titles" className="sm:col-span-2">
          <TagInput
            ariaLabel="Add job title"
            value={prefs.targetTitles}
            onChange={(v) => set("targetTitles", v)}
            placeholder="Frontend Developer, Full-stack Engineer…"
          />
        </Field>
        <Field label="Home country">
          <Input value={prefs.homeCountry} onChange={(e) => set("homeCountry", e.target.value)} placeholder="Tunisia" />
        </Field>
        <Field label="Home city">
          <Input value={prefs.homeCity} onChange={(e) => set("homeCity", e.target.value)} placeholder="Tunis" />
        </Field>
        <Field label="Languages I can work in" className="sm:col-span-2">
          <TagInput
            ariaLabel="Add working language"
            value={prefs.workLanguages}
            onChange={(v) => set("workLanguages", v)}
            placeholder="English, French…"
          />
        </Field>
        <Field label="Preferred countries for relocation" className="sm:col-span-2">
          <TagInput
            ariaLabel="Add relocation country"
            value={prefs.relocationCountries}
            onChange={(v) => set("relocationCountries", v)}
            placeholder="Germany, Netherlands, Canada…"
          />
        </Field>
        <Field label="Minimum salary (yearly, optional)">
          <div className="flex gap-2">
            <Input
              type="number"
              min={0}
              inputMode="numeric"
              value={prefs.minSalary ?? ""}
              onChange={(e) =>
                set("minSalary", e.target.value === "" ? null : Math.max(0, Math.round(Number(e.target.value))))
              }
            />
            <Input
              aria-label="Currency"
              className="w-24 shrink-0"
              maxLength={3}
              value={prefs.salaryCurrency}
              onChange={(e) => set("salaryCurrency", e.target.value.toUpperCase())}
            />
          </div>
        </Field>
        <Field label="Seniority">
          <Select value={prefs.seniority} onChange={(e) => set("seniority", Seniority.parse(e.target.value))}>
            {Seniority.options.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
        </Field>
      </div>
    </Card>
  );
}
