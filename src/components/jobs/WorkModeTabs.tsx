"use client";

import { Globe, Home, Layers, Plane, type LucideIcon } from "lucide-react";
import { cx } from "@/components/ui";
import type { Facet } from "@/lib/jobs/query";

export type WorkModeChoice = "" | "local" | "remote" | "relocation";

/** The three kinds of offer, as one prominent choice above the job list. */
export function WorkModeTabs({
  value,
  onChange,
  facets,
  homeCountry,
}: {
  value: WorkModeChoice;
  onChange: (mode: WorkModeChoice) => void;
  facets?: Facet[];
  homeCountry?: string;
}) {
  const count = (mode: string) => facets?.find((f) => f.value === mode)?.count ?? 0;
  const total = facets?.reduce((sum, f) => sum + f.count, 0) ?? 0;
  const tabs: { mode: WorkModeChoice; label: string; hint: string; Icon: LucideIcon; n: number }[] = [
    { mode: "", label: "All offers", hint: "Every kind", Icon: Layers, n: total },
    { mode: "local", label: "Local", hint: homeCountry ? `In ${homeCountry}` : "In your country", Icon: Home, n: count("local") },
    { mode: "remote", label: "Remote", hint: "Work from home", Icon: Globe, n: count("remote") },
    { mode: "relocation", label: "Relocation", hint: "Move abroad", Icon: Plane, n: count("relocation") },
  ];

  return (
    <div role="radiogroup" aria-label="Kind of offer" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {tabs.map(({ mode, label, hint, Icon, n }) => {
        const active = value === mode;
        return (
          <button
            key={mode || "all"}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(mode)}
            className={cx(
              "flex items-center gap-3 rounded-xl border p-3 text-start transition-[border-color,background-color,box-shadow] duration-200",
              active ? "border-primary bg-primary-soft shadow-card" : "border-line bg-surface hover:border-line-strong",
            )}
          >
            <span className={cx("grid size-9 shrink-0 place-items-center rounded-lg", active ? "bg-primary text-on-primary" : "bg-chip text-muted")}>
              <Icon className="size-4" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="flex items-baseline gap-1.5">
                <span className={cx("text-sm font-semibold", active ? "text-primary-strong" : "text-fg")}>{label}</span>
                <span className="text-xs tabular-nums text-faint">{n}</span>
              </span>
              <span className="block truncate text-xs text-muted">{hint}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
