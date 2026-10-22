"use client";

import { ArrowRight, Briefcase, FileText, ShieldCheck, Sparkles } from "lucide-react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Alert, Button, Field, Input, Spinner } from "@/components/ui";
import { passwordProblems } from "@/lib/auth/password";
import { apiFetch, jsonInit } from "@/lib/fetcher";
import { PasswordField } from "./PasswordField";

/** Only same-site paths, so ?next= can't send you to another site. */
function safeNext(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

const FEATURES = [
  { Icon: Briefcase, text: "Jobs from 10 boards, matched to your resume" },
  { Icon: Sparkles, text: "AI match scores with matched and missing skills" },
  { Icon: FileText, text: "Cover letters and tailored resumes, checked for honesty" },
  { Icon: ShieldCheck, text: "Private to your account, with your own AI key" },
];

export function LoginPage() {
  const params = useSearchParams();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [signupOpen, setSignupOpen] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ user: unknown; signupOpen: boolean }>("/api/auth/me")
      .then((r) => {
        // Already signed in: go on.
        if (r.user) window.location.replace(safeNext(params.get("next")));
        setSignupOpen(r.signupOpen);
      })
      .catch(() => {});
  }, [params]);

  const registering = mode === "register";
  const confirmMismatch = registering && confirm.length > 0 && confirm !== password;
  const canSubmit = registering
    ? passwordProblems(password, email).length === 0 && confirm === password && email.length > 0
    : email.length > 0 && password.length > 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/auth/${mode}`, jsonInit("POST", registering ? { email, password, name } : { email, password }));
      // Full navigation so every page starts with the new session.
      window.location.assign(registering ? "/settings?welcome=1" : safeNext(params.get("next")));
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const switchMode = () => {
    setMode(registering ? "login" : "register");
    setError(null);
    setConfirm("");
  };

  return (
    <div className="mx-auto grid max-w-4xl items-center gap-10 py-4 md:grid-cols-2 md:py-10">
      <div className="hidden animate-fade-in md:block">
        <Image src="/logo-mark.png" alt="" width={72} height={72} className="rounded-2xl shadow-pop ring-1 ring-line" priority />
        <h1 className="mt-6 text-3xl font-semibold tracking-tight text-fg">Find the jobs that fit you, and apply with confidence.</h1>
        <ul className="mt-6 space-y-3">
          {FEATURES.map(({ Icon, text }) => (
            <li key={text} className="flex items-center gap-3 text-sm text-muted">
              <span className="grid size-8 place-items-center rounded-lg bg-primary-soft text-primary">
                <Icon className="size-4" aria-hidden />
              </span>
              {text}
            </li>
          ))}
        </ul>
      </div>

      <div className="animate-rise">
        <div className="rounded-2xl border border-line bg-surface p-6 shadow-pop sm:p-8">
          <div className="mb-6">
            <Image src="/logo-mark.png" alt="" width={48} height={48} className="mb-4 rounded-xl ring-1 ring-line md:hidden" />
            <h2 className="text-xl font-semibold text-fg">{registering ? "Create your account" : "Welcome back"}</h2>
            <p className="mt-1 text-sm text-muted">
              {registering ? "Your profile, jobs and AI key stay private to your account." : "Sign in to continue your job search."}
            </p>
          </div>

          <form onSubmit={submit} className="space-y-4" noValidate>
            {registering && (
              <Field label="Name (optional)">
                <Input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
            )}
            <Field label="Email">
              <Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value.trim())} />
            </Field>
            <PasswordField
              label="Password"
              value={password}
              onChange={setPassword}
              autoComplete={registering ? "new-password" : "current-password"}
              showRules={registering}
              email={email}
            />
            {registering && (
              <PasswordField
                label="Confirm password"
                value={confirm}
                onChange={setConfirm}
                autoComplete="new-password"
                error={confirmMismatch ? "The passwords don't match." : undefined}
              />
            )}
            {error && <Alert tone="error">{error}</Alert>}
            <Button type="submit" className="w-full py-2.5" disabled={busy || !canSubmit}>
              {busy ? <Spinner /> : null}
              {registering ? "Create account" : "Sign in"}
              {!busy && <ArrowRight className="size-4" aria-hidden />}
            </Button>
          </form>
        </div>

        {signupOpen && (
          <p className="mt-4 text-center text-sm text-muted">
            {registering ? "Already have an account? " : "No account yet? "}
            <button type="button" className="font-medium text-primary hover:underline" onClick={switchMode}>
              {registering ? "Sign in" : "Create one"}
            </button>
          </p>
        )}
      </div>
    </div>
  );
}
