"use client";

import { Settings as SettingsIcon, Sparkles } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Alert, Button, Card, Field, Input, PageHeader, PageSkeleton, Spinner } from "@/components/ui";
import { AppearanceCard, ChangePasswordCard } from "./AccountCards";
import { apiFetch, jsonInit } from "@/lib/fetcher";

interface Settings {
  aiProvider: "server" | "gemini";
  geminiKeyLast4: string | null;
  geminiModel: string;
  aiHonestyReview: boolean;
  server: { available: boolean; name: string | null };
}

export function SettingsPage() {
  const params = useSearchParams();
  const welcome = params.get("welcome") === "1";
  const [settings, setSettings] = useState<Settings | null>(null);
  const [choice, setChoice] = useState<"server" | "gemini">("gemini");
  const [key, setKey] = useState("");
  const [model, setModel] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [email, setEmail] = useState("");

  const apply = (s: Settings) => {
    setSettings(s);
    setChoice(s.aiProvider === "server" && !s.server.available ? "gemini" : s.aiProvider);
    setModel(s.geminiModel);
    setKey("");
  };

  useEffect(() => {
    apiFetch<Settings>("/api/settings")
      .then(apply)
      .catch((e: Error) => setNotice({ tone: "error", text: e.message }));
    apiFetch<{ user: { email: string } | null }>("/api/auth/me")
      .then((r) => setEmail(r.user?.email ?? ""))
      .catch(() => {});
  }, []);

  const save = async (extra: { removeGeminiKey?: boolean } = {}) => {
    setSaving(true);
    setNotice(null);
    try {
      const s = await apiFetch<Settings>(
        "/api/settings",
        jsonInit("PUT", {
          // After removing your key, fall back to the server's AI when there is one.
          aiProvider: extra.removeGeminiKey ? (settings?.server.available ? "server" : "gemini") : choice,
          geminiKey: extra.removeGeminiKey ? undefined : key || undefined,
          geminiModel: model,
          ...extra,
        }),
      );
      apply(s);
      setNotice({ tone: "success", text: extra.removeGeminiKey ? "Key removed." : key ? "Key checked with Google and saved." : "Saved." });
    } catch (e) {
      setNotice({ tone: "error", text: (e as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const setHonestyReview = async (on: boolean) => {
    setNotice(null);
    try {
      apply(await apiFetch<Settings>("/api/settings", jsonInit("PATCH", { aiHonestyReview: on })));
    } catch (e) {
      setNotice({ tone: "error", text: (e as Error).message });
    }
  };

  if (!settings) {
    return notice ? (
      <Alert tone="error">{notice.text}</Alert>
    ) : (
      <PageSkeleton cards={3} />
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <PageHeader icon={SettingsIcon} title="Settings" description="Your AI key, password and appearance." />
        {welcome && (
          <div className="mt-3">
            <Alert tone="success">
              Account created. Add your free Gemini key below to use the AI features, then upload your resume on the Profile page.
            </Alert>
          </div>
        )}
      </div>

      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}

      <Card
        icon={Sparkles}
        title="AI"
        description="Used only when you ask: to read your resume and write cover letters and tailored resumes. Searching, classifying, matching and tracking jobs never use it, so they don't touch your daily quota."
      >
        <div className="space-y-4">
          <label className="flex items-start gap-3 rounded-md border border-line p-3">
            <input type="radio" name="ai" className="mt-1" checked={choice === "gemini"} onChange={() => setChoice("gemini")} />
            <span className="flex-1 text-sm">
              <span className="font-medium">My own Google Gemini key (free)</span>
              <span className="mt-0.5 block text-muted">
                Create a free key at{" "}
                <a className="text-primary underline" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">
                  aistudio.google.com/apikey
                </a>{" "}
                (Google account, no card). Google&apos;s free tier has daily limits, and Google uses free-tier content to improve its products.
              </span>
            </span>
          </label>

          {choice === "gemini" && (
            <div className="space-y-3 ps-7">
              <Field
                label="Gemini API key"
                hint={settings.geminiKeyLast4 ? `A key ending in …${settings.geminiKeyLast4} is saved. Paste a new one to replace it.` : "It's checked with Google, then stored encrypted. It's never shown again or shared with other users."}
              >
                <Input
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={settings.geminiKeyLast4 ? `…${settings.geminiKeyLast4}` : "AIza…"}
                  value={key}
                  onChange={(e) => setKey(e.target.value.trim())}
                />
              </Field>
              <Field label="Model" hint="Any model marked free on ai.google.dev/gemini-api/docs/pricing.">
                <Input value={model} onChange={(e) => setModel(e.target.value.trim())} />
              </Field>
            </div>
          )}

          <label className={`flex items-start gap-3 rounded-md border border-line p-3 ${settings.server.available ? "" : "opacity-50"}`}>
            <input
              type="radio"
              name="ai"
              className="mt-1"
              disabled={!settings.server.available}
              checked={choice === "server"}
              onChange={() => setChoice("server")}
            />
            <span className="text-sm">
              <span className="font-medium">Use the server&apos;s AI</span>
              <span className="mt-0.5 block text-muted">
                {settings.server.available ? `${settings.server.name}, set up by whoever runs this app.` : "Not available: this server has no shared AI set up."}
              </span>
            </span>
          </label>

          <div className="flex flex-wrap gap-2">
            <Button onClick={() => save()} disabled={saving || (choice === "gemini" && !key && !settings.geminiKeyLast4)}>
              {saving && <Spinner />} {key ? "Check and save key" : "Save"}
            </Button>
            {settings.geminiKeyLast4 && (
              <Button variant="danger" disabled={saving} onClick={() => save({ removeGeminiKey: true })}>
                Remove my key
              </Button>
            )}
          </div>

          <label className="flex items-start gap-3 border-t border-line pt-4">
            <input
              type="checkbox"
              className="mt-1"
              checked={settings.aiHonestyReview}
              onChange={(e) => setHonestyReview(e.target.checked)}
            />
            <span className="text-sm">
              <span className="font-medium">AI honesty review of tailored resumes</span>
              <span className="mt-0.5 block text-muted">
                A second AI call per resume that looks for inflated claims (&quot;contributed&quot; → &quot;led&quot;). It roughly doubles the
                quota a resume uses. Without it, the free rule checks still flag numbers, tools and skills that aren&apos;t in your profile.
              </span>
            </span>
          </label>
        </div>
      </Card>

      <ChangePasswordCard email={email} />
      <AppearanceCard />
    </div>
  );
}
