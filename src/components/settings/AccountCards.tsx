"use client";

import { KeyRound, Palette } from "lucide-react";
import { useState, type FormEvent } from "react";
import { PasswordField } from "@/components/auth/PasswordField";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Alert, Button, Card, Spinner } from "@/components/ui";
import { passwordProblems } from "@/lib/auth/password";
import { apiFetch, jsonInit } from "@/lib/fetcher";

export function AppearanceCard() {
  return (
    <Card icon={Palette} title="Appearance" description="Light, dark, or follow your device's setting. Saved in this browser.">
      <ThemeToggle withLabels />
    </Card>
  );
}

export function ChangePasswordCard({ email }: { email: string }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const valid = current.length > 0 && passwordProblems(next, email).length === 0 && next === confirm;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    setNotice(null);
    try {
      await apiFetch("/api/auth/password", jsonInit("POST", { currentPassword: current, newPassword: next }));
      setCurrent("");
      setNext("");
      setConfirm("");
      setNotice({ tone: "success", text: "Password changed. Your other devices were signed out." });
    } catch (err) {
      setNotice({ tone: "error", text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card icon={KeyRound} title="Password" description="Changing it signs you out everywhere else.">
      <form onSubmit={submit} className="max-w-md space-y-4" noValidate>
        <PasswordField label="Current password" value={current} onChange={setCurrent} autoComplete="current-password" />
        <PasswordField label="New password" value={next} onChange={setNext} autoComplete="new-password" showRules email={email} />
        <PasswordField
          label="Confirm new password"
          value={confirm}
          onChange={setConfirm}
          autoComplete="new-password"
          error={confirm && confirm !== next ? "The passwords don't match." : undefined}
        />
        {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
        <Button type="submit" disabled={!valid || busy}>
          {busy && <Spinner />} Change password
        </Button>
      </form>
    </Card>
  );
}
