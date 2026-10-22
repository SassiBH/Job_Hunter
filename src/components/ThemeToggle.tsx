"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { cx } from "./ui";
import { useTheme, type ThemeMode } from "./theme";

const OPTIONS: { mode: ThemeMode; label: string; Icon: typeof Sun }[] = [
  { mode: "light", label: "Light", Icon: Sun },
  { mode: "dark", label: "Dark", Icon: Moon },
  { mode: "system", label: "System", Icon: Monitor },
];

/** Compact light / dark / system switch. */
export function ThemeToggle({ withLabels = false }: { withLabels?: boolean }) {
  const { mode, setMode } = useTheme();
  return (
    <div role="radiogroup" aria-label="Theme" className="inline-flex rounded-lg border border-line bg-surface-2 p-0.5">
      {OPTIONS.map(({ mode: m, label, Icon }) => (
        <button
          key={m}
          type="button"
          role="radio"
          aria-checked={mode === m}
          title={`${label} theme`}
          onClick={() => setMode(m)}
          className={cx(
            "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition-all",
            mode === m ? "bg-surface text-primary shadow-card" : "text-muted hover:text-fg",
          )}
        >
          <Icon className="size-3.5" aria-hidden />
          {withLabels ? label : <span className="sr-only">{label}</span>}
        </button>
      ))}
    </div>
  );
}
