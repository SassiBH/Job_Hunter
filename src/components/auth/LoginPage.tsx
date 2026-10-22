"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Alert, Button, Card, Field, Input, Spinner } from "@/components/ui";
import { apiFetch, jsonInit } from "@/lib/fetcher";

/** Only same-site paths, so ?next= can't send you to another site. */
function safeNext(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

export function LoginPage() {
  const params = useSearchParams();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [signupOpen, setSignupOpen] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/auth/${mode}`, jsonInit("POST", mode === "login" ? { email, password } : { email, password, name }));
      // Full navigation so every page starts with the new session.
      window.location.assign(mode === "register" ? "/settings?welcome=1" : safeNext(params.get("next")));
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-sm space-y-6 py-6">
      <div className="text-center">
        <h1 className="text-2xl font-semibold">{mode === "login" ? "Sign in" : "Create your account"}</h1>
        <p className="mt-1 text-sm text-slate-500">
          {mode === "login" ? "Your profile, job searches and applications are private to your account." : "Each account has its own profile, jobs and AI key."}
        </p>
      </div>
      <Card>
        <form onSubmit={submit} className="space-y-4">
          {mode === "register" && (
            <Field label="Name (optional)">
              <Input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
          )}
          <Field label="Email">
            <Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Password" hint={mode === "register" ? "At least 8 characters." : undefined}>
            <Input
              type="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              required
              minLength={mode === "register" ? 8 : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          {error && <Alert tone="error">{error}</Alert>}
          <Button type="submit" className="w-full" disabled={busy}>
            {busy && <Spinner />} {mode === "login" ? "Sign in" : "Create account"}
          </Button>
        </form>
      </Card>
      {signupOpen && (
        <p className="text-center text-sm text-slate-600">
          {mode === "login" ? "No account yet? " : "Already have an account? "}
          <button
            type="button"
            className="font-medium text-indigo-600 hover:underline"
            onClick={() => {
              setMode(mode === "login" ? "register" : "login");
              setError(null);
            }}
          >
            {mode === "login" ? "Create one" : "Sign in"}
          </button>
        </p>
      )}
    </div>
  );
}
