"use client";

import { Check, Eye, EyeOff, X } from "lucide-react";
import { useId, useState } from "react";
import { checkPassword, passwordStrength, STRENGTH_LABELS } from "@/lib/auth/password";
import { cx, Input } from "@/components/ui";

const METER_COLORS = ["bg-danger", "bg-danger", "bg-warn", "bg-success", "bg-success"];

/** Password input with a show/hide button and, for new passwords, live rules and a strength meter. */
export function PasswordField({
  label,
  value,
  onChange,
  autoComplete,
  showRules = false,
  email = "",
  error,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: "current-password" | "new-password";
  showRules?: boolean;
  email?: string;
  error?: string;
}) {
  const [visible, setVisible] = useState(false);
  const id = useId();
  const rules = checkPassword(value, email);
  const strength = passwordStrength(value, email);

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-muted">
        {label}
      </label>
      <div className="relative">
        <Input
          id={id}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          spellCheck={false}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={showRules ? `${id}-rules` : undefined}
          className="pe-10"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-0 end-0 grid w-10 place-items-center rounded-e-lg text-faint transition-colors hover:text-fg"
          aria-label={visible ? "Hide password" : "Show password"}
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}

      {showRules && (
        <div id={`${id}-rules`} className="mt-2.5 space-y-2">
          <div className="flex items-center gap-2">
            <div className="flex flex-1 gap-1" aria-hidden>
              {[1, 2, 3, 4].map((step) => (
                <span
                  key={step}
                  className={cx(
                    "h-1.5 flex-1 rounded-full transition-colors duration-300",
                    // One segment per strength level; "Too weak" still shows one red segment.
                    value && step <= Math.max(strength, 1) ? METER_COLORS[strength] : "bg-chip",
                  )}
                />
              ))}
            </div>
            <span className={cx("w-20 text-end text-xs font-medium", strength >= 3 ? "text-success" : strength === 2 ? "text-warn" : "text-muted")}>
              {value ? STRENGTH_LABELS[strength] : ""}
            </span>
          </div>
          <ul className="grid gap-1 text-xs sm:grid-cols-2">
            {rules.map((r) => (
              <li key={r.id} className={cx("flex items-center gap-1.5 transition-colors", r.ok ? "text-success" : "text-muted")}>
                {r.ok ? <Check className="size-3.5 shrink-0" aria-hidden /> : <X className="size-3.5 shrink-0 text-faint" aria-hidden />}
                <span>
                  {r.label}
                  <span className="sr-only">{r.ok ? " (met)" : " (not met)"}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
