"use client";

import { useState } from "react";
import { Button, Card } from "@/components/ui";
import type { HonestyFlag } from "@/lib/resume/schema";
import type { Profile } from "@/schemas/profile";

/** Human label for a flag path such as "experience.e0.2". */
export function pathLabel(path: string, profile: Profile): string {
  if (path === "headline") return "Headline";
  if (path === "summary") return "Summary";
  if (path === "skills") return "Skills";
  if (path === "review") return "Honesty review";
  const [section, id, index] = path.split(".");
  if (section === "experience") {
    const role = profile.experience[Number(id.slice(1))];
    const where = role ? `${role.role} at ${role.company}` : id;
    return index === undefined ? where : `${where}, bullet ${Number(index) + 1}`;
  }
  if (section === "projects") return `Project: ${profile.projects[Number(id.slice(1))]?.name ?? id}`;
  return path;
}

export function FlagsPanel({
  flags,
  profile,
  disabled,
  onToggle,
}: {
  flags: HonestyFlag[];
  profile: Profile;
  disabled: boolean;
  onToggle: (flag: HonestyFlag, dismissed: boolean) => void;
}) {
  const [showDismissed, setShowDismissed] = useState(false);
  const open = flags.filter((f) => !f.dismissed);
  const dismissed = flags.filter((f) => f.dismissed);

  if (flags.length === 0) {
    return (
      <Card title="Honesty check">
        <p className="text-sm text-emerald-700">✓ Everything in this version is backed by your profile.</p>
      </Card>
    );
  }

  return (
    <Card
      title={open.length ? `Honesty check: ${open.length} to review` : "Honesty check: all reviewed"}
      description="Things in the tailored resume that your profile doesn't show. Fix the text, or dismiss a flag if it's actually true (and consider adding it to your profile). Export is available once every flag is resolved."
    >
      {open.length > 0 && (
        <ul className="space-y-2">
          {open.map((f) => (
            <li key={f.id} className="flex flex-wrap items-start justify-between gap-2 rounded-md border border-amber-200 bg-amber-50 p-3">
              <div className="min-w-0 flex-1 text-sm">
                <p className="text-xs font-medium uppercase tracking-wide text-amber-800">
                  {pathLabel(f.path, profile)} · {f.origin === "claude" ? "Claude review" : "rule check"}
                </p>
                <p className="mt-0.5 text-slate-800">{f.message}</p>
                {f.kind !== "number" && f.kind !== "term" && f.kind !== "skill" && f.path !== "review" && (
                  <q className="mt-1 block text-xs italic text-slate-600">{f.text}</q>
                )}
              </div>
              <Button variant="secondary" className="px-2 py-1 text-xs" disabled={disabled} onClick={() => onToggle(f, true)}>
                Dismiss
              </Button>
            </li>
          ))}
        </ul>
      )}
      {dismissed.length > 0 && (
        <div className="mt-3">
          <button type="button" className="text-xs text-slate-500 hover:underline" onClick={() => setShowDismissed((s) => !s)}>
            {showDismissed ? "Hide" : "Show"} {dismissed.length} dismissed
          </button>
          {showDismissed && (
            <ul className="mt-2 space-y-1">
              {dismissed.map((f) => (
                <li key={f.id} className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    {pathLabel(f.path, profile)}: {f.message}
                  </span>
                  <Button variant="ghost" className="px-2 py-0.5 text-xs" disabled={disabled} onClick={() => onToggle(f, false)}>
                    Restore
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
}
